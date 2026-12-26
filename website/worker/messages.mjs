// Private Ada conversations. Only a submitted question and the replies go
// here. Neither manuscripts nor the local bot transcript are API inputs.
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const pageSize = 30, messageLimit = 200;
const missing = 'Conversation not found.';
const unavailable = 'Ada’s inbox is unavailable. Please try again later.';

async function summary(db, user) {
  // The portrait polls this endpoint. Fetch the role and notification
  // fields in one query, without selecting a subject or the message body.
  return db.prepare(`
    SELECT inbox.owner=? AS owner, recent.id AS latestId, recent.thread_id AS latestThreadId,
      coalesce(recent.unread,0) AS unread
    FROM ada_inbox inbox LEFT JOIN (
      SELECT id, thread_id, count(*) OVER () AS unread
      FROM ada_messages WHERE recipient=? AND read_at IS NULL
      ORDER BY seq DESC LIMIT 1
    ) recent ON 1 WHERE inbox.singleton=1`).bind(user.id,user.id).first();
}

async function listThreads(db, user, before, requireValue) {
  let cursor = null;
  if (before !== null) {
    requireValue(uuid.test(before), 'Invalid messages cursor.');
    cursor = await db.prepare('SELECT seq FROM ada_messages WHERE id=? AND (sender=? OR recipient=?)')
      .bind(before, user.id, user.id).first('seq');
    requireValue(cursor, missing, 404);
  }
  // Restrict to a participant even when showing the support inbox. A new
  // recipient can never see conversations addressed to someone else.
  const {results} = await db.prepare(`
    SELECT root.id, substr(root.body,1,100) AS subject, a.username,
      substr(last.body,1,145) AS preview, last.created_at AS updatedAt, last.id AS lastId,
      (SELECT count(*) FROM ada_messages m WHERE m.thread_id=root.id
        AND m.recipient=? AND m.read_at IS NULL) AS unread
    FROM ada_messages root JOIN accounts a ON a.id=root.sender
    JOIN ada_messages last ON last.seq=(SELECT max(seq) FROM ada_messages WHERE thread_id=root.id)
    WHERE root.id=root.thread_id AND (root.sender=? OR root.recipient=?)
      AND (? IS NULL OR last.seq<?)
    ORDER BY last.seq DESC LIMIT ?`)
    .bind(user.id, user.id, user.id, cursor, cursor, pageSize+1).all();
  const threads = results.slice(0, pageSize);
  return {threads, next:results.length > pageSize ? threads.at(-1).lastId : null};
}

async function threadDetail(db, user, threadId, ownerId, requireValue) {
  const {results} = await db.prepare(`
    SELECT m.id, m.body, m.created_at AS createdAt, m.sender, a.username,
      (m.recipient=? AND m.read_at IS NULL) AS unread
    FROM ada_messages m JOIN ada_messages root ON root.id=m.thread_id
      JOIN accounts a ON a.id=root.sender
    WHERE m.thread_id=? AND (root.sender=? OR root.recipient=?)
    ORDER BY m.seq`).bind(user.id, threadId, user.id, user.id).all();
  requireValue(results.length, missing, 404);
  const thread = {
    id:threadId, subject:Array.from(results[0].body).slice(0,100).join(''),
    username:results[0].username, lastId:results.at(-1).id,
    unread:results.reduce((count,m)=>count+m.unread,0)
  };
  const messages = results.map(({id,body,createdAt,sender,unread})=>({
    id, body, createdAt, unread:!!unread, fromOwner:sender===ownerId && id!==threadId
  }));
  return {thread,messages};
}

async function acknowledge(db, user, threadId, lastId, requireValue) {
  requireValue(typeof lastId==='string' && uuid.test(lastId), 'Select the last message you saw.');
  const row = await db.prepare(`
    SELECT seq FROM ada_messages WHERE id=? AND thread_id=? AND (sender=? OR recipient=?)`)
    .bind(lastId, threadId, user.id, user.id).first();
  requireValue(row, missing, 404);
  // Never mark a concurrently arriving reply or the other party's mail.
  await db.prepare(`UPDATE ada_messages SET read_at=?
    WHERE recipient=? AND thread_id=? AND read_at IS NULL AND seq<=?`)
    .bind(new Date().toISOString(), user.id, threadId, row.seq).run();
}

async function post(db, user, ownerId, threadId, data, {json,rate,requireValue}) {
  const body = typeof data.body==='string' ? data.body.trim() : '';
  requireValue(body.length && body.length<=2000 && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ud800-\udfff]/u.test(body),
    'Write a message of 1–2,000 characters.');
  requireValue(typeof data.nonce==='string' && uuid.test(data.nonce), 'Missing message identifier.');
  const nonce = data.nonce.toLowerCase();
  const prior = async () => {
    const row = await db.prepare('SELECT id,thread_id AS threadId,body FROM ada_messages WHERE sender=? AND nonce=?')
      .bind(user.id, nonce).first();
    if (!row) return null;
    requireValue(row.body===body && (threadId ? row.threadId===threadId && row.threadId!==row.id : row.id===row.threadId),
      'This message identifier was already used. Start a new message.', 409);
    return json({threadId:row.threadId,id:row.id});
  };
  const saved = await prior();
  if (saved) return saved;
  await rate(db, threadId?'ada-reply':'ada-question', user.id, user.id===ownerId ? 240 : threadId ? 60 : 12);
  const id = crypto.randomUUID(), createdAt = new Date().toISOString();
  // A single atomic insert handles both the length cap and racing retries.
  // Recipient selection always comes from the pinned inbox or the original
  // question. Even a reply ID cannot be used to create another thread.
  const statement = threadId ? db.prepare(`
    INSERT INTO ada_messages (id,thread_id,sender,recipient,nonce,body,created_at)
    SELECT ?,root.id,?,CASE WHEN root.sender=? THEN root.recipient ELSE root.sender END,?,?,?
    FROM ada_messages root
    WHERE root.id=? AND root.id=root.thread_id AND root.recipient=?
      AND (root.sender=? OR root.recipient=?)
      AND (SELECT count(*) FROM ada_messages WHERE thread_id=root.id) < ?
    ON CONFLICT(sender,nonce) DO NOTHING RETURNING id`)
    .bind(id,user.id,user.id,nonce,body,createdAt,threadId,ownerId,user.id,user.id,messageLimit)
    : db.prepare(`
    INSERT INTO ada_messages (id,thread_id,sender,recipient,nonce,body,created_at)
    SELECT ?,?,?,owner,?,?,? FROM ada_inbox WHERE singleton=1 AND owner=?
    ON CONFLICT(sender,nonce) DO NOTHING RETURNING id`)
    .bind(id,id,user.id,nonce,body,createdAt,ownerId);
  if (await statement.first()) return json({threadId:threadId||id,id},201);
  const retry = await prior();
  if (retry) return retry;
  requireValue(threadId, unavailable, 503);
  const found = await db.prepare(`SELECT 1 FROM ada_messages WHERE id=? AND id=thread_id
    AND recipient=? AND (sender=? OR recipient=?)`).bind(threadId, ownerId, user.id, user.id).first();
  requireValue(found, missing, 404);
  requireValue(false, 'This conversation is full. Please start a new question.',409);
}

export async function messages(request,url,db,user,helpers) {
  const {input,json,requireValue} = helpers;
  const route = url.pathname.match(/^\/api\/messages(?:\/([^/]+)(\/read)?)?$/);
  requireValue(route && (!route[1] || uuid.test(route[1])), missing, 404);
  const [,threadId,read] = route;
  const get = request.method==='GET';
  requireValue((get && !read) || request.method==='POST','Method not allowed.',405);
  const badge = get && !threadId && url.searchParams.get('summary')==='1';
  if (!user && badge) return json({user:null,unread:0});
  requireValue(user,'Sign in to use Messages.',401);
  if (get && !threadId) {
    const status = await summary(db,user);
    requireValue(status,unavailable,503);
    const page = badge ? {} : await listThreads(db,user,url.searchParams.get('before'),requireValue);
    return json({user,...status,owner:!!status.owner,...page});
  }
  const account = await db.prepare('SELECT owner FROM ada_inbox WHERE singleton=1').first();
  requireValue(account,unavailable,503);
  if (get) return json({user,owner:account.owner===user.id,...await threadDetail(db,user,threadId,account.owner,requireValue)});
  const data = await input(request,16_384);
  requireValue(!Object.hasOwn(data,'expectedUserId') || data.expectedUserId===user.id,
    'Your signed-in account changed. Reopen Messages and try again.',409);
  const fields = read ? ['lastId','expectedUserId'] : ['body','nonce','expectedUserId'];
  requireValue(Object.keys(data).every(key=>fields.includes(key)),'Unexpected message field.');
  if (read) {
    await acknowledge(db,user,threadId,data.lastId,requireValue);
    return json({ok:true});
  }
  return post(db,user,account.owner,threadId,data,helpers);
}
