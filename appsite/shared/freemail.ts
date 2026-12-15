/**
 * Domains where anybody can have an address: a code shared "by everyone at
 * gmail.com" would be a code for everybody. A campaign that gives one code
 * per domain (`worker/outreach.ts`) gives people at these their own code
 * instead. Not every such domain in the world is here; the large ones are,
 * and the crew can always choose one code per person.
 */
export const FREE_MAIL: ReadonlySet<string> = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "msn.com", "passport.com",
  "hotmail.co.uk", "hotmail.de", "hotmail.fr", "hotmail.es", "hotmail.it", "outlook.de", "outlook.fr", "outlook.es", "live.de", "live.co.uk", "live.fr", "live.it",
  "yahoo.com", "yahoo.co.uk", "yahoo.de", "yahoo.fr", "yahoo.es", "yahoo.it", "yahoo.com.br", "yahoo.co.jp", "yahoo.co.in", "ymail.com", "rocketmail.com",
  "icloud.com", "me.com", "mac.com", "aol.com", "aim.com",
  "proton.me", "protonmail.com", "protonmail.ch", "pm.me", "tutanota.com", "tutanota.de", "tuta.io", "tuta.com",
  "gmx.de", "gmx.net", "gmx.at", "gmx.ch", "gmx.com", "web.de", "t-online.de", "freenet.de", "mail.de", "posteo.de", "aon.at", "chello.at", "a1.net", "bluewin.ch",
  "mail.com", "email.com", "zoho.com", "zohomail.com", "fastmail.com", "fastmail.fm", "hey.com", "hushmail.com", "mailbox.org", "runbox.com", "disroot.org", "riseup.net",
  "mail.ru", "inbox.ru", "list.ru", "bk.ru", "yandex.ru", "yandex.com", "ya.ru", "rambler.ru", "ukr.net",
  "qq.com", "163.com", "126.com", "sina.com", "sohu.com", "yeah.net", "aliyun.com", "naver.com", "hanmail.net", "daum.net", "nate.com",
  "libero.it", "virgilio.it", "tiscali.it", "alice.it", "orange.fr", "free.fr", "laposte.net", "wanadoo.fr", "sfr.fr", "seznam.cz", "centrum.cz",
  "wp.pl", "o2.pl", "interia.pl", "onet.pl", "rediffmail.com", "btinternet.com", "sky.com", "virginmedia.com", "talktalk.net",
  "comcast.net", "verizon.net", "att.net", "sbcglobal.net", "cox.net", "charter.net", "earthlink.net", "bellsouth.net", "optonline.net",
  "terra.com.br", "uol.com.br", "bol.com.br", "ig.com.br", "telenet.be", "skynet.be", "ziggo.nl", "kpnmail.nl", "home.nl", "planet.nl",
]);

/** The domain of an address, lower case; empty for something that is not one. */
export function domainOf(email: string): string {
  const at = String(email ?? "").lastIndexOf("@");
  return at < 0 ? "" : email.slice(at + 1).trim().toLowerCase();
}

/** Whether a domain is one where anybody can have an address. */
export const isFreeMail = (domain: string) => FREE_MAIL.has(domain.toLowerCase());
