// Textos enviados pelo servidor (api/cron.js): SMS aos clientes e o resumo
// semanal por email à oficina. Traduzidos com src/locales (chaves em português).
// (Sem importar i18n.js: este ficheiro é usado pelo servidor.)
const k = (text) => text;

// SMS: curtos (uma mensagem tem 160 caracteres) e sem acentos ao enviar.
export const SMS_TEXT = {
  soon: k("{workshop}: a revisão do {plate} está a chegar{when}. {contact}Histórico: {url}"),
  overdue: k("{workshop}: a revisão do {plate} está em atraso. {contact}Histórico: {url}"),
};
// Só entra se o SMS continuar a caber numa mensagem.
export const SMS_CONTACT = k("Marcações: {phone}. ");

export const DIGEST = {
  subject: k("Esta semana tem {n} lembretes por enviar"),
  subjectOne: k("Esta semana tem 1 lembrete por enviar"),
  intro: k("Estes clientes têm a revisão atrasada ou quase na altura e ainda não receberam lembrete:"),
  more: k("e mais {n}."),
  button: k("Abrir os lembretes"),
  overdue: k("Atrasado"),
  soon: k("A vencer"),
  footer: k("Recebe este resumo à segunda-feira porque tem lembretes por enviar. Pode desligá-lo em Personalizar."),
};
