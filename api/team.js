// Equipa da oficina (vários utilizadores).
//   POST /api/team { action: "list" }           -> { members, isOwner, max }
//   POST /api/team { action: "invite", email }  -> convida (só o dono)
//   POST /api/team { action: "remove", user_id } -> retira (só o dono)
//
// Os membros entram com o seu próprio email e palavra-passe e usam a
// subscrição do dono (ver has_active_subscription() em supabase/schema.sql).
import { HttpError, appOrigin, findUserByEmail, getAdmin, handle, json, readJson, requestLang, userFromRequest } from "./_lib.js";
import { alreadyExists, isUnusedInvite } from "./_account.js";

const MAX_TEAM = 10; // pessoas por oficina, contando com o dono

/** Oficina de quem faz o pedido e se é o dono. */
async function context(request) {
  const user = await userFromRequest(request);
  const admin = getAdmin();
  const { data: member, error } = await admin.from("workshop_members").select("workshop_id, role").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  if (!member) throw new HttpError(404, "Esta conta ainda não tem oficina.");
  const { data: workshop, error: wError } = await admin.from("workshops").select("id, name, owner_id").eq("id", member.workshop_id).single();
  if (wError) throw wError;
  return { user, admin, workshop, isOwner: workshop.owner_id === user.id };
}

async function listMembers(admin, workshopId) {
  const { data, error } = await admin
    .from("workshop_members")
    .select("user_id, email, role, created_at")
    .eq("workshop_id", workshopId)
    .order("created_at");
  if (error) throw error;
  const members = [];
  for (const m of data) {
    const { data: u } = await admin.auth.admin.getUserById(m.user_id);
    members.push({ ...m, pending: !!u?.user && isUnusedInvite(u.user) });
  }
  return members;
}

async function ownerHasSubscription(admin, ownerId) {
  const { data, error } = await admin.from("subscriptions").select("status").eq("user_id", ownerId).maybeSingle();
  if (error) throw error;
  return ["active", "trialing", "past_due"].includes(data?.status);
}

async function invite(request, { admin, workshop }, body) {
  const email = String(body.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Indique um email válido.");
  if (!(await ownerHasSubscription(admin, workshop.owner_id))) throw new HttpError(402, "A subscrição não está ativa.");

  const { count, error: cError } = await admin.from("workshop_members").select("user_id", { count: "exact", head: true }).eq("workshop_id", workshop.id);
  if (cError) throw cError;
  if (count >= MAX_TEAM) throw new HttpError(409, "A equipa já tem o número máximo de pessoas.");

  let user = await findUserByEmail(admin, email);
  if (user) {
    // Uma pessoa só pode pertencer a uma oficina. Uma conta solta (sem oficina
    // nem subscrição, p.ex. retirada de outra equipa) pode ser reaproveitada.
    const [{ data: member }, { data: sub }, { data: owned }] = await Promise.all([
      admin.from("workshop_members").select("workshop_id").eq("user_id", user.id).maybeSingle(),
      admin.from("subscriptions").select("user_id").eq("user_id", user.id).maybeSingle(),
      admin.from("workshops").select("id").eq("owner_id", user.id).maybeSingle(),
    ]);
    if (member?.workshop_id === workshop.id) throw new HttpError(409, "Esta pessoa já faz parte da equipa.");
    if (member || sub || owned) throw new HttpError(409, "Este email já está a ser usado noutra oficina.");
  } else {
    // O Supabase envia o email "convite" (supabase/email-templates/convite.html):
    // team_workshop muda o texto para "foi convidado para a equipa da oficina X".
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${appOrigin(request)}/app`,
      data: { lang: requestLang(request), team_workshop: workshop.name },
    });
    if (error) {
      if (alreadyExists(error)) throw new HttpError(409, "Este email já está a ser usado noutra oficina.");
      throw error;
    }
    user = data.user;
  }

  const { error } = await admin.from("workshop_members").insert({ user_id: user.id, workshop_id: workshop.id, email, role: "member" });
  if (error) throw error;
  return { existing: !!user.last_sign_in_at };
}

async function remove({ admin, workshop, user }, body) {
  const id = String(body.user_id || "");
  if (!id || id === user.id || id === workshop.owner_id) throw new HttpError(400, "Não é possível retirar o dono da oficina.");
  const { data, error } = await admin.from("workshop_members").delete().eq("user_id", id).eq("workshop_id", workshop.id).select("user_id");
  if (error) throw error;
  if (!data.length) throw new HttpError(404, "Esta pessoa não faz parte da equipa.");
  // A conta deixa de servir para alguma coisa: apaga-a (a não ser que tenha subscrição própria).
  const { data: sub } = await admin.from("subscriptions").select("user_id").eq("user_id", id).maybeSingle();
  if (!sub) {
    const { error: dError } = await admin.auth.admin.deleteUser(id);
    if (dError) console.error("team: deleteUser", dError);
  }
}

export const POST = handle(async (request) => {
  const ctx = await context(request);
  const body = await readJson(request);
  if (body.action === "list")
    return json(200, { members: await listMembers(ctx.admin, ctx.workshop.id), isOwner: ctx.isOwner, max: MAX_TEAM });
  if (!ctx.isOwner) throw new HttpError(403, "Só o dono da oficina pode gerir a equipa.");
  if (body.action === "invite") {
    const result = await invite(request, ctx, body);
    return json(200, { ok: true, ...result, members: await listMembers(ctx.admin, ctx.workshop.id) });
  }
  if (body.action === "remove") {
    await remove(ctx, body);
    return json(200, { ok: true, members: await listMembers(ctx.admin, ctx.workshop.id) });
  }
  throw new HttpError(400, "Pedido inválido.");
});
