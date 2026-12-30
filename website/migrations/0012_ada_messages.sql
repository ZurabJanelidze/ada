-- Pin the existing recipient during migration. If absent, leave the mailbox
-- disabled. A later signup or change of username must never grant access.
CREATE TABLE ada_inbox (
  singleton INTEGER PRIMARY KEY CHECK (singleton=1),
  owner TEXT NOT NULL REFERENCES accounts(id)
);
INSERT INTO ada_inbox(singleton, owner)
  SELECT 1, id FROM accounts WHERE username='zurabjanelidze';

-- Each question starts a thread whose public ID is the opening message ID.
-- Local sequence numbers provide a strict order even within a millisecond.
CREATE TABLE ada_messages (
  seq INTEGER PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  thread_id TEXT NOT NULL REFERENCES ada_messages(id) ON DELETE CASCADE,
  sender TEXT NOT NULL REFERENCES accounts(id),
  recipient TEXT NOT NULL REFERENCES accounts(id),
  nonce TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  created_at TEXT NOT NULL,
  read_at TEXT,
  UNIQUE(sender, nonce)
);
CREATE INDEX ada_message_thread ON ada_messages(thread_id, seq DESC);
CREATE INDEX ada_message_unread ON ada_messages(recipient, seq DESC) WHERE read_at IS NULL;
CREATE INDEX ada_message_outgoing ON ada_messages(sender, seq DESC) WHERE id=thread_id;
CREATE INDEX ada_message_incoming ON ada_messages(recipient, seq DESC) WHERE id=thread_id;
