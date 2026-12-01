import http from 'node:http';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const folder = resolve(process.env.DATA_DIR || 'data');
mkdirSync(folder, { recursive: true });
const db = new DatabaseSync(resolve(folder, 'portfolio.sqlite'));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS content (
    id INTEGER PRIMARY KEY, kind TEXT NOT NULL, slug TEXT NOT NULL, title TEXT NOT NULL,
    body TEXT NOT NULL, target TEXT NOT NULL, position INTEGER NOT NULL, published INTEGER NOT NULL,
    UNIQUE(kind, slug)
  );
  CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS inquiries (id INTEGER PRIMARY KEY, name TEXT, email TEXT, message TEXT, created TEXT);
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`);
const save = db.prepare(`INSERT INTO content (id,kind,slug,title,body,target,position,published)
  VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
  kind=excluded.kind, slug=excluded.slug, title=excluded.title, body=excluded.body,
  target=excluded.target, position=excluded.position, published=excluded.published`);
const login = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const salt = randomBytes(32);
const passwordHash = process.env.ADMIN_PASSWORD?.length >= 16 ? scryptSync(process.env.ADMIN_PASSWORD, salt, 64) : null;
const secure = process.env.NODE_ENV === 'production';
const origin = process.env.PUBLIC_ORIGIN || '';
if (secure && (!origin.startsWith('https://') || !passwordHash || !login)) {
  throw new Error('Production requires an HTTPS PUBLIC_ORIGIN, ADMIN_EMAIL, and ADMIN_PASSWORD of at least 16 characters.');
}

if (!db.prepare("SELECT 1 FROM settings WHERE key='seeded'").get()) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const entries = [
      ['page','home','I build websites that work for your business.','Muhammad Sohail Khan · Software engineer and digital marketer. WordPress, WooCommerce, full-stack development, and SEO.','',0,1],
      ['section','wordpress','WordPress & WooCommerce','Launch a fast, manageable site or storefront built around the way you sell.','home',10,1],
      ['section','development','Full-stack development','Get a custom web application or integration with a clear path from requirements to launch.','home',20,1],
      ['section','growth','SEO & digital marketing','Improve how customers find your site and what happens after their first visit.','home',30,1],
      ['menu','services','Services','','/#services',10,1],
      ['menu','about','About','','/p/about',20,1],
      ['menu','contact','Contact','','/#contact',30,1],
      ['page','about','About Sohail','I’m Muhammad Sohail Khan, a software engineer and digital marketer based in Pakistan, working remotely. I work across WordPress, WooCommerce, full-stack development, SEO, and email marketing.','',10,1],
    ];
    if (!db.prepare("SELECT 1 FROM settings WHERE key='seeded'").get()) {
      for (const row of entries) save.run(null,...row);
      db.exec("INSERT INTO settings VALUES ('seeded','1')");
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

const escape = (value = '') => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const hash = value => createHash('sha256').update(value).digest('hex');
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const kinds = ['page','section','menu','post','project'];
const publicRows = kind => db.prepare('SELECT * FROM content WHERE kind=? AND published=1 ORDER BY position,id').all(kind);
const findPublic = (kind, slug) => db.prepare('SELECT * FROM content WHERE kind=? AND slug=? AND published=1').get(kind,slug);
const field = (label, name, value = '', type = 'text', attributes = '') => `<label>${label}<input name="${name}" value="${escape(value)}" type="${type}" ${attributes}></label>`;
const area = (label, name, value = '', attributes = '') => `<label>${label}<textarea name="${name}" rows="5" ${attributes}>${escape(value)}</textarea></label>`;
const typography = value => `<p class="prose">${escape(value)}</p>`;
const button = label => `<button>${label}</button>`;
const cookies = req => (req.headers.cookie || '').match(/(?:^|;\s*)studio=([a-f0-9]{64})(?:;|$)/)?.[1];
const session = req => {
  const token = cookies(req);
  return token && db.prepare('SELECT 1 FROM sessions WHERE token=? AND expires>?').get(hash(token),Date.now());
};
const cookie = (token, age) => `studio=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;
const nav = () => publicRows('menu').map(row => `<a href="${escape(row.target)}">${escape(row.title)}</a>`).join('');
const shell = (title, body, description = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} | Sohail Khan</title><meta name="description" content="${escape(description)}">
<link rel="stylesheet" href="/style.css"></head><body>
<a class="skip" href="#main">Skip to content</a>
<header><a class="brand" href="/">Sohail Khan<span>.</span></a><nav aria-label="Main navigation">${nav()}</nav></header>
<main id="main">${body}</main><footer><a href="/">Muhammad Sohail Khan</a><a href="/classic">Multilingual portfolio</a><a href="/admin">Studio login</a></footer></body></html>`;
const form = (action, markup, label) => `<form method="post" action="${action}">${markup}${button(label)}</form>`;
const card = row => `<article class="card" id="${escape(row.slug)}"><h3>${escape(row.title)}</h3>${typography(row.body)}</article>`;
function collection(kind, title) {
  const rows = publicRows(kind);
  return rows.length ? `<section class="band"><h2>${title}</h2><div class="grid">${rows.map(row =>
    `<article class="card"><h3><a href="/${kind}/${row.slug}">${escape(row.title)}</a></h3>${typography(row.body.slice(0,150) + (row.body.length > 150 ? '…' : ''))}</article>`).join('')}</div></section>` : '';
}
function sections(slug) {
  const rows = publicRows('section').filter(row => row.target === slug);
  return rows.length ? `<section class="band" id="services"><h2>${slug === 'home' ? 'What I do' : 'More details'}</h2><div class="grid">${rows.map(card).join('')}</div></section>` : '';
}
function home(sent) {
  const page = findPublic('page','home');
  const title = page?.title || 'Muhammad Sohail Khan';
  return shell(title,`<section class="hero"><div class="hero-copy"><p class="eyebrow">MUHAMMAD SOHAIL KHAN</p><h1>${escape(title)}</h1>
  ${typography(page?.body)}<a class="button" href="#contact">Discuss your project</a></div>
  <div class="visual"><img src="/portrait.jpg" alt="Muhammad Sohail Khan" fetchpriority="high" width="560" height="700"></div></section>
  ${sections('home')}${collection('project','Selected work')}${collection('post','Writing')}
  <section class="band contact" id="contact"><div><h2>Let’s talk about your project.</h2><p>Tell me what you’re building and how I can help.</p>
  <p><a href="mailto:msohailkhan511@gmail.com">Email me</a> · <a href="https://wa.me/923138427518">WhatsApp</a></p></div>
  ${sent ? '<p role="status">Your inquiry was sent.</p>' : form('/inquiry',field('Name','name','','text','required maxlength="100" autocomplete="name"')+field('Email','email','','email','required maxlength="254" autocomplete="email"')+area('Project details','message','','required maxlength="5000"'),'Send inquiry')}</section>`,page?.body);
}
function dashboard(id) {
  const record = id ? db.prepare('SELECT * FROM content WHERE id=?').get(id) : null;
  const rows = db.prepare('SELECT * FROM content ORDER BY kind,position,id').all();
  const editor = kind => {
    const row = record || {kind,slug:'',title:'',body:'',target:'',position:10,published:0};
    const isHome = row.kind === 'page' && row.slug === 'home';
    const targetLabel = row.kind === 'section' ? 'Parent page slug (e.g. home)' : row.kind === 'menu' ? 'Destination (e.g. /p/about or https://example.com)' : 'External project link';
    const fields = `<input type="hidden" name="id" value="${row.id || ''}"><input type="hidden" name="kind" value="${row.kind}">`+
      field('Title','title',row.title,'text','required maxlength="160"')+
      field('Slug','slug',row.slug,'text',`required maxlength="80" pattern="[a-z0-9]+(-[a-z0-9]+)*" ${isHome ? 'readonly' : ''}`)+
      (row.kind === 'menu' ? '' : area('Content','body',row.body,'maxlength="20000"'))+
      (['section','menu','project'].includes(row.kind) ? field(targetLabel,'target',row.target,'text','maxlength="400"') : '')+
      field('Display order','position',row.position,'number','required min="0" max="9999"')+
      `<label class="check"><input type="checkbox" name="published" ${row.published ? 'checked' : ''} ${isHome ? 'disabled' : ''}> Published</label>`;
    return form('/admin/save',fields,'Save ' + row.kind) +
      (row.id && !isHome ? form('/admin/delete',`<input type="hidden" name="id" value="${row.id}"><label class="check"><input name="confirm" type="checkbox" required> Confirm permanent deletion</label>`,'Delete '+row.kind) : '');
  };
  const inbox = db.prepare('SELECT * FROM inquiries ORDER BY id DESC LIMIT 100').all();
  return shell('Portfolio Studio',`<section class="band studio"><div class="studio-title"><h1>Portfolio Studio</h1>${form('/admin/logout','','Sign out')}</div>
  <div class="studio-grid"><div><h2>Content</h2><ul class="records">${rows.map(row => `<li><a href="/admin?edit=${row.id}">${escape(row.title)}</a><small>${row.kind} · ${row.published ? 'Published' : 'Draft'}</small></li>`).join('')}</ul>
  <h2>Latest inquiries</h2>${inbox.map(item => `<details><summary>${escape(item.name)} · ${escape(item.created.slice(0,10))}</summary><p>${escape(item.email)}</p>${typography(item.message)}</details>`).join('') || '<p>No inquiries yet.</p>'}</div>
  <div><h2>${record ? 'Edit '+record.kind : 'Add content'}</h2>${record ? '<p><a href="/admin">Add new content</a></p>'+editor(record.kind) : kinds.map(kind => `<details><summary>Add ${kind}</summary>${editor(kind)}</details>`).join('')}</div></div></section>`);
}
const loginPage = message => shell('Studio login',`<section class="band login"><h1>Studio login</h1>
  ${message ? `<p role="alert">${escape(message)}</p>` : ''}
  ${form('/admin/login',field('Email','email','','email','required autocomplete="username"')+
  field('Password','password','','password','required autocomplete="current-password"'),'Sign in')}</section>`);
function respond(res,status,body,type='text/html; charset=utf-8',headers={}) {
  res.writeHead(status,{'Content-Type':type,...headers});
  res.end(body);
}
const redirect = (res,path,headers={}) => respond(res,303,'','text/plain',{Location:path,...headers});
const fail = (res,status,message) => respond(res,status,shell('Request status',`<section class="band"><h1>${escape(message)}</h1><a href="/">Return home</a></section>`));
async function readForm(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    size += chunk.length;
    if (size > 100_000) {
      req.resume();
      return null;
    }
    chunks.push(chunk);
  }
  return new URLSearchParams(Buffer.concat(chunks).toString());
}
function limited(key,max,windowMs) {
  const now = Date.now();
  db.prepare('DELETE FROM attempts WHERE until<=?').run(now);
  const {count} = db.prepare(`INSERT INTO attempts VALUES (?,1,?) ON CONFLICT(key)
    DO UPDATE SET count=count+1 RETURNING count`).get(key,now+windowMs);
  return count > max;
}
const safeTarget = target => /^\/(?!\/)[a-z0-9_/#-]*$/i.test(target) || (() => {
  try { const url = new URL(target); return url.protocol === 'https:' && !url.username && !url.password; }
  catch { return false; }
})();
function updateContent(res, fields) {
  const [kind,slug,title,body,target] = ['kind','slug','title','body','target'].map(key => (fields.get(key) || '').trim());
  const id = Number(fields.get('id')) || null;
  const position = Number(fields.get('position'));
  const existing = id ? db.prepare('SELECT * FROM content WHERE id=?').get(id) : null;
  const isHome = existing?.kind === 'page' && existing.slug === 'home';
  if (!kinds.includes(kind) || !slugPattern.test(slug) || slug.length > 80 || !title || title.length > 160 ||
      body.length > 20000 || target.length > 400 || !Number.isInteger(position) || position < 0 || position > 9999 ||
      (id && existing?.kind !== kind) || (isHome && slug !== 'home') ||
      (kind === 'section' && !db.prepare("SELECT 1 FROM content WHERE kind='page' AND slug=?").get(target)) ||
      (kind === 'menu' && !safeTarget(target)) || (kind === 'project' && target && !safeTarget(target))) {
    return fail(res,400,'Check the content fields and try again.');
  }
  if (db.prepare('SELECT 1 FROM content WHERE kind=? AND slug=? AND id<>?').get(kind,slug,id || 0)) {
    return fail(res,409,'This slug is already in use.');
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    save.run(id,kind,slug,title,body,target,position,Number(isHome || fields.has('published')));
    if (kind === 'page' && existing && existing.slug !== slug) {
      db.prepare("UPDATE content SET target=? WHERE kind='section' AND target=?").run(slug,existing.slug);
      db.prepare("UPDATE content SET target=? WHERE kind='menu' AND target=?").run('/p/'+slug,'/p/'+existing.slug);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  redirect(res,'/admin');
}

http.createServer(async (req,res) => {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options','DENY');
  if (secure) res.setHeader('Strict-Transport-Security','max-age=31536000');
  try {
    const url = new URL(req.url,'http://localhost');
    const path = url.pathname;
    if (path !== '/classic') res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    if (path.startsWith('/admin')) {
      res.setHeader('Cache-Control','no-store');
      res.setHeader('X-Robots-Tag','noindex');
    }
    if (req.method === 'GET') {
      if (path === '/') return respond(res,200,home(url.searchParams.get('sent') === '1'));
      if (path === '/style.css') return respond(res,200,readFileSync(new URL('./style.css',import.meta.url)),'text/css; charset=utf-8');
      if (path === '/portrait.jpg') return respond(res,200,readFileSync(new URL('./portrait.jpg',import.meta.url)),'image/jpeg');
      if (path === '/classic') return respond(res,200,readFileSync(new URL('./index.html',import.meta.url)));
      if (path === '/admin') return session(req) ? respond(res,200,dashboard(Number(url.searchParams.get('edit')))) : respond(res,200,loginPage());
      const match = path.match(/^\/(p|post|project)\/([a-z0-9-]+)$/);
      const kind = match?.[1] === 'p' ? 'page' : match?.[1];
      const row = match && findPublic(kind,match[2]);
      if (row) return respond(res,200,shell(row.title,`<article class="band detail"><h1>${escape(row.title)}</h1>
        ${typography(row.body)}${kind === 'project' && row.target ? `<a class="button" href="${escape(row.target)}">View project</a>` : ''}</article>
        ${kind === 'page' ? sections(row.slug) : ''}`,row.body.slice(0,160)));
      return fail(res,404,'Page not found.');
    }
    if (req.method !== 'POST') return fail(res,405,'Method not allowed.');
    const expected = origin || `http://${req.headers.host}`;
    if (req.headers.origin !== expected) return fail(res,403,'This request could not be verified.');
    const fields = await readForm(req);
    if (!fields) return fail(res,400,'Invalid form submission.');
    const ip = process.env.TRUST_PROXY === '1'
      ? (req.headers['x-forwarded-for'] || '').split(',').at(-1)?.trim() || req.socket.remoteAddress
      : req.socket.remoteAddress;
    if (path === '/admin/login') {
      if (!passwordHash || !login) return respond(res,503,loginPage('The owner account needs to be configured.'));
      if (limited('login:'+ip,8,900_000) || limited('login:all',60,900_000)) return respond(res,429,loginPage('Too many attempts. Try again in 15 minutes.'));
      const password = fields.get('password') || '';
      const valid = password.length <= 1024 && timingSafeEqual(passwordHash,scryptSync(password,salt,64));
      if (!valid || fields.get('email')?.trim().toLowerCase() !== login) return respond(res,401,loginPage('Email or password is incorrect.'));
      db.prepare('DELETE FROM sessions WHERE expires<=? OR token=?').run(Date.now(),hash(cookies(req) || ''));
      const token = randomBytes(32).toString('hex');
      db.prepare('INSERT INTO sessions VALUES (?,?)').run(hash(token),Date.now()+28_800_000);
      return redirect(res,'/admin',{'Set-Cookie':cookie(token,28800)});
    }
    if (path === '/inquiry') {
      if (limited('inquiry:'+ip,5,600_000)) return fail(res,429,'Too many messages. Please try again later.');
      const [name,email,message] = ['name','email','message'].map(key => (fields.get(key) || '').trim());
      if (!name || name.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message || message.length > 5000) {
        return fail(res,400,'Enter a name, valid email, and project details.');
      }
      db.prepare('INSERT INTO inquiries (name,email,message,created) VALUES (?,?,?,?)').run(name,email,message,new Date().toISOString());
      return redirect(res,'/?sent=1#contact');
    }
    if (!path.startsWith('/admin/')) return fail(res,404,'Page not found.');
    if (!session(req)) return fail(res,401,'Sign in to continue.');
    if (path === '/admin/logout') {
      db.prepare('DELETE FROM sessions WHERE token=?').run(hash(cookies(req)));
      return redirect(res,'/admin',{'Set-Cookie':cookie('',0)});
    }
    if (path === '/admin/save') return updateContent(res,fields);
    if (path === '/admin/delete') {
      const id = Number(fields.get('id'));
      if (!fields.has('confirm') || !Number.isSafeInteger(id)) return fail(res,400,'Confirm deletion to continue.');
      const row = db.prepare('SELECT * FROM content WHERE id=?').get(id);
      if (!row) return fail(res,404,'Content not found.');
      if (row.kind === 'page' && (row.slug === 'home' || db.prepare("SELECT 1 FROM content WHERE (kind='section' AND target=?) OR (kind='menu' AND target=?)").get(row.slug,'/p/'+row.slug))) {
        return fail(res,409,'Remove linked sections and menu items before deleting this page.');
      }
      db.prepare('DELETE FROM content WHERE id=?').run(id);
      return redirect(res,'/admin');
    }
    return fail(res,404,'Page not found.');
  } catch (error) {
    console.error(error);
    if (!res.headersSent) fail(res,500,'Something went wrong. Please try again.');
    else res.end();
  }
}).listen(Number(process.env.PORT || 3000),process.env.HOST || '127.0.0.1');
