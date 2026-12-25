
ALTER TABLE yz_songs ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE yz_songs ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_yz_songs_review_status ON yz_songs (review_status, reviewed_at);

CREATE TABLE IF NOT EXISTS yz_admin_accounts (
  id text PRIMARY KEY,
  label text NOT NULL,
  level integer NOT NULL CHECK (level IN (1,2)),
  token_hash text NOT NULL UNIQUE,
  enabled boolean NOT NULL DEFAULT true,
  is_master boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  last_ip text
);

CREATE TABLE IF NOT EXISTS yz_admin_ip_approvals (
  id text PRIMARY KEY,
  admin_id text NOT NULL REFERENCES yz_admin_accounts(id) ON DELETE CASCADE,
  ip text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by text,
  UNIQUE (admin_id, ip)
);

ALTER TABLE yz_admin_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE yz_admin_ip_approvals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON yz_admin_accounts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON yz_admin_ip_approvals FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION yz_rpc(p_secret text, p_op text, p_data jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row jsonb;
  v_rows jsonb;
  v_data jsonb;
  v_w jsonb;
  v_now timestamptz := now();
  v_ids text[];
  v_song jsonb;
BEGIN
  IF p_secret IS NULL OR encode(sha256(p_secret::bytea), 'hex') <> '<SET_YZ_CLOUD_RPC_SECRET_SHA256>'80b9a0f827' THEN
    RAISE EXCEPTION 'YZ_CLOUD_UNAUTHORIZED';
  END IF;
  v_data := COALESCE(p_data, '{}'::jsonb);
  v_w := COALESCE(v_data->'where', '{}'::jsonb);

  CASE p_op

    WHEN 'account_find_unique' THEN
      SELECT to_jsonb(t) INTO v_row FROM yz_accounts t
      WHERE (v_w->>'username' IS NOT NULL AND t.username = v_w->>'username')
         OR (v_w->>'id' IS NOT NULL AND t.id = v_w->>'id')
      LIMIT 1;
      RETURN COALESCE(v_row, 'null'::jsonb);

    WHEN 'account_find_unique_or_throw' THEN
      SELECT to_jsonb(t) INTO v_row FROM yz_accounts t WHERE t.id = v_w->>'id' LIMIT 1;
      IF v_row IS NULL THEN RAISE EXCEPTION 'YZ_ACCOUNT_NOT_FOUND'; END IF;
      RETURN v_row;

    WHEN 'account_create' THEN
      INSERT INTO yz_accounts (id, username, password_hash, must_change_pwd)
      VALUES (v_data->>'id', v_data->>'username', v_data->>'passwordHash', true)
      ON CONFLICT (username) DO NOTHING
      RETURNING to_jsonb(yz_accounts.*) INTO v_row;
      RETURN COALESCE(v_row, 'null'::jsonb);

    WHEN 'account_update' THEN
      UPDATE yz_accounts t SET
        password_hash = COALESCE(v_data->'data'->>'passwordHash', t.password_hash),
        must_change_pwd = COALESCE((v_data->'data'->>'mustChangePwd')::boolean, t.must_change_pwd),
        permanent_ban = COALESCE((v_data->'data'->>'permanentBan')::boolean, t.permanent_ban),
        ban_days = CASE WHEN v_data->'data' ? 'banDays' THEN (v_data->'data'->>'banDays')::integer ELSE t.ban_days END,
        banned_at = CASE WHEN v_data->'data' ? 'bannedAt' THEN (v_data->'data'->>'bannedAt')::timestamptz ELSE t.banned_at END,
        banned_until = CASE WHEN v_data->'data' ? 'bannedUntil' THEN (v_data->'data'->>'bannedUntil')::timestamptz ELSE t.banned_until END,
        last_login_at = COALESCE((v_data->'data'->>'lastLoginAt')::timestamptz, t.last_login_at)
      WHERE t.id = v_data->>'id'
      RETURNING to_jsonb(t.*) INTO v_row;
      RETURN COALESCE(v_row, 'null'::jsonb);

    WHEN 'account_count' THEN
      IF (v_data->>'banned')::boolean IS TRUE THEN
        SELECT to_jsonb(count(*)) INTO v_row FROM yz_accounts t
        WHERE t.permanent_ban = true OR (t.banned_until IS NOT NULL AND t.banned_until > v_now);
      ELSE
        SELECT to_jsonb(count(*)) INTO v_row FROM yz_accounts;
      END IF;
      RETURN v_row;

    WHEN 'account_find_many' THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', a.id, 'username', a.username, 'mustChangePwd', a.must_change_pwd,
        'bannedUntil', a.banned_until, 'bannedAt', a.banned_at, 'banDays', a.ban_days,
        'permanentBan', a.permanent_ban, 'createdAt', a.created_at, 'lastLoginAt', a.last_login_at,
        'sessions', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('ip', s.ip, 'lastSeenAt', s.last_seen_at) ORDER BY s.last_seen_at DESC)
          FROM yz_sessions s WHERE s.account_id = a.id AND s.expires_at > v_now
        ), '[]'::jsonb)
      ) ORDER BY a.last_login_at DESC NULLS LAST, a.created_at DESC), '[]'::jsonb)
      INTO v_rows
      FROM (
        SELECT * FROM yz_accounts t
        WHERE (NULLIF(v_data->>'q', '') IS NULL OR t.username ILIKE '%' || (v_data->>'q') || '%')
        ORDER BY t.last_login_at DESC NULLS LAST, t.created_at DESC
        LIMIT COALESCE((v_data->>'take')::integer, 200)
      ) a;
      RETURN v_rows;

    WHEN 'session_find_many' THEN
      SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.last_seen_at DESC), '[]'::jsonb)
      INTO v_rows
      FROM yz_sessions t
      WHERE (v_w->>'ip' IS NULL OR t.ip = v_w->>'ip')
        AND (v_w->>'accountId' IS NULL OR t.account_id = v_w->>'accountId')
        AND (v_w->>'expiresAtGt' IS NULL OR t.expires_at > (v_w->>'expiresAtGt')::timestamptz)
        AND (v_w->>'tokenHash' IS NULL OR t.token_hash = v_w->>'tokenHash')
        AND (v_w->>'idNot' IS NULL OR t.id <> v_w->>'idNot');
      RETURN v_rows;

    WHEN 'session_find_unique' THEN
      SELECT jsonb_build_object(
        'id', s.id, 'tokenHash', s.token_hash, 'accountId', s.account_id,
        'ip', s.ip, 'createdAt', s.created_at, 'lastSeenAt', s.last_seen_at, 'expiresAt', s.expires_at,
        'account', to_jsonb(a)
      ) INTO v_row
      FROM yz_sessions s JOIN yz_accounts a ON a.id = s.account_id
      WHERE s.token_hash = v_w->>'tokenHash'
      LIMIT 1;
      RETURN COALESCE(v_row, 'null'::jsonb);

    WHEN 'session_create' THEN
      INSERT INTO yz_sessions (id, token_hash, account_id, ip, created_at, last_seen_at, expires_at)
      VALUES (v_data->>'id', v_data->>'tokenHash', v_data->>'accountId', v_data->>'ip',
              COALESCE((v_data->>'createdAt')::timestamptz, v_now), v_now, (v_data->>'expiresAt')::timestamptz)
      RETURNING to_jsonb(yz_sessions.*) INTO v_row;
      RETURN v_row;

    WHEN 'session_update' THEN
      UPDATE yz_sessions SET last_seen_at = v_now WHERE id = v_data->>'id'
      RETURNING to_jsonb(yz_sessions.*) INTO v_row;
      RETURN COALESCE(v_row, 'null'::jsonb);

    WHEN 'session_delete' THEN
      DELETE FROM yz_sessions WHERE id = v_w->>'id';
      RETURN '{}'::jsonb;

    WHEN 'session_delete_many' THEN
      DELETE FROM yz_sessions
      WHERE (v_w->>'accountId' IS NULL OR account_id = v_w->>'accountId')
        AND (v_w->>'ip' IS NULL OR ip = v_w->>'ip')
        AND (v_w->>'tokenHash' IS NULL OR token_hash = v_w->>'tokenHash')
        AND (v_w->>'idNot' IS NULL OR id <> v_w->>'idNot');
      RETURN jsonb_build_object('count', 0);

    WHEN 'user_upsert' THEN
      SELECT to_jsonb(t) INTO v_row FROM yz_users t
      WHERE (v_w->>'deviceId' IS NOT NULL AND t.device_id = v_w->>'deviceId')
         OR (v_w->>'accountId' IS NOT NULL AND t.account_id = v_w->>'accountId')
      LIMIT 1;
      IF v_row IS NOT NULL THEN
        UPDATE yz_users SET last_seen_at = v_now,
          account_id = COALESCE(v_data->'update'->>'accountId', account_id)
        WHERE id = v_row->>'id'
        RETURNING to_jsonb(yz_users.*) INTO v_row;
      ELSE
        INSERT INTO yz_users (id, device_id, account_id, created_at, last_seen_at)
        VALUES (v_data->'create'->>'id', v_data->'create'->>'deviceId', v_data->'create'->>'accountId', v_now, v_now)
        RETURNING to_jsonb(yz_users.*) INTO v_row;
      END IF;
      RETURN v_row;

    WHEN 'song_find_many' THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', s.id, 'platform', s.platform, 'sourceId', s.source_id, 'title', s.title,
        'artist', s.artist, 'coverUrl', s.cover_url, 'sourceUrl', s.source_url,
        'createdByUserId', s.created_by_user_id, 'createdByIp', s.created_by_ip,
        'createdByAccount', s.created_by_account, 'createdAt', s.created_at,
        'expiresAt', s.expires_at, 'isActive', s.is_active, 'cycleId', s.cycle_id,
        'normalizedTitle', s.normalized_title, 'reviewStatus', s.review_status, 'reviewedAt', s.reviewed_at,
        'votes', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', v.id, 'userId', v.user_id, 'songId', v.song_id, 'createdAt', v.created_at
          )) FROM yz_votes v
          WHERE v.song_id = s.id
            AND (v_data->'includeVotes'->>'expiresAtGt' IS NULL OR v.expires_at > (v_data->'includeVotes'->>'expiresAtGt')::timestamptz)
        ), '[]'::jsonb)
      ) ORDER BY s.created_at DESC), '[]'::jsonb)
      INTO v_rows
      FROM yz_songs s
      WHERE (v_w->>'expiresAtGt' IS NULL OR s.expires_at > (v_w->>'expiresAtGt')::timestamptz)
        AND (v_w->>'isActive' IS NULL OR s.is_active = (v_w->>'isActive')::boolean)
        AND (v_w->>'createdByUserId' IS NULL OR s.created_by_user_id = v_w->>'createdByUserId')
        AND (v_w->>'reviewStatus' IS NULL OR s.review_status = v_w->>'reviewStatus')
        AND (v_w->>'reviewedAtLte' IS NULL OR (s.reviewed_at IS NOT NULL AND s.reviewed_at <= (v_w->>'reviewedAtLte')::timestamptz))
        AND (v_w->>'ids' IS NULL OR s.id = ANY(ARRAY(SELECT jsonb_array_elements_text(v_w->'ids'))));
      RETURN v_rows;

    WHEN 'song_find_first' THEN
      SELECT to_jsonb(t) INTO v_row FROM yz_songs t
      WHERE (v_w->>'createdByUserId' IS NULL OR t.created_by_user_id = v_w->>'createdByUserId')
        AND (v_w->>'expiresAtGt' IS NULL OR t.expires_at > (v_w->>'expiresAtGt')::timestamptz)
        AND (v_w->>'reviewStatus' IS NULL OR t.review_status = v_w->>'reviewStatus')
        AND (
          (v_w->>'platform' IS NULL AND v_w->>'sourceId' IS NULL AND v_w->>'normalizedTitle' IS NULL)
          OR (v_w->>'platform' IS NOT NULL AND t.platform = v_w->>'platform' AND t.source_id = v_w->>'sourceId')
          OR (v_w->>'normalizedTitle' IS NOT NULL AND t.normalized_title = v_w->>'normalizedTitle')
        )
      LIMIT 1;
      RETURN COALESCE(v_row, 'null'::jsonb);

    WHEN 'song_find_unique' THEN
      SELECT to_jsonb(t) INTO v_row FROM yz_songs t WHERE t.id = v_w->>'id' LIMIT 1;
      RETURN COALESCE(v_row, 'null'::jsonb);

    WHEN 'song_create' THEN
      INSERT INTO yz_songs (
        id, platform, source_id, title, artist, cover_url, source_url,
        created_by_user_id, created_by_ip, created_by_account, created_at, expires_at,
        is_active, cycle_id, normalized_title
      ) VALUES (
        v_data->>'id', v_data->>'platform', v_data->>'sourceId', v_data->>'title',
        v_data->>'artist', v_data->>'coverUrl', v_data->>'sourceUrl',
        v_data->>'createdByUserId', v_data->>'createdByIp', v_data->>'createdByAccount',
        COALESCE((v_data->>'createdAt')::timestamptz, v_now), (v_data->>'expiresAt')::timestamptz,
        true, v_data->>'cycleId', v_data->>'normalizedTitle'
      )
      RETURNING to_jsonb(yz_songs.*) INTO v_row;
      RETURN v_row;

    WHEN 'song_update_review' THEN
      UPDATE yz_songs SET
        review_status = v_data->>'status',
        reviewed_at = v_now,
        expires_at = CASE
          WHEN v_data->>'status' = 'rejected' THEN LEAST(expires_at, v_now + interval '30 days')
          ELSE expires_at
        END
      WHERE id = v_data->>'id'
      RETURNING to_jsonb(yz_songs.*) INTO v_row;
      IF v_row IS NOT NULL AND v_data->>'status' = 'rejected' THEN
        DELETE FROM yz_votes WHERE song_id = v_data->>'id';
      END IF;
      RETURN COALESCE(v_row, 'null'::jsonb);

    WHEN 'song_delete_many' THEN
      SELECT ARRAY(SELECT id FROM yz_songs WHERE
        (v_w->>'expiresAtLte' IS NOT NULL AND expires_at <= (v_w->>'expiresAtLte')::timestamptz)
        OR (v_w->>'expiresAtLte' IS NULL AND v_w->>'reviewStatus' IS NULL AND v_w->>'reviewedAtLte' IS NULL
            AND expires_at <= v_now)
        OR (v_w->>'reviewStatus' IS NOT NULL AND review_status = v_w->>'reviewStatus'
            AND (v_w->>'reviewedAtLte' IS NULL OR (reviewed_at IS NOT NULL AND reviewed_at <= (v_w->>'reviewedAtLte')::timestamptz)))
      ) INTO v_ids;
      DELETE FROM yz_votes WHERE song_id = ANY(v_ids);
      DELETE FROM yz_songs WHERE id = ANY(v_ids);
      RETURN jsonb_build_object('count', COALESCE(array_length(v_ids, 1), 0));

    WHEN 'vote_find_first' THEN
      SELECT to_jsonb(t) INTO v_row FROM yz_votes t
      WHERE (v_w->>'userId' IS NULL OR t.user_id = v_w->>'userId')
        AND (v_w->>'songId' IS NULL OR t.song_id = v_w->>'songId')
        AND (v_w->>'expiresAtGt' IS NULL OR t.expires_at > (v_w->>'expiresAtGt')::timestamptz)
      LIMIT 1;
      RETURN COALESCE(v_row, 'null'::jsonb);

    WHEN 'vote_create' THEN
      INSERT INTO yz_votes (id, song_id, user_id, created_at, expires_at, cycle_id)
      VALUES (v_data->>'id', v_data->>'songId', v_data->>'userId',
              COALESCE((v_data->>'createdAt')::timestamptz, v_now),
              (v_data->>'expiresAt')::timestamptz, v_data->>'cycleId')
      ON CONFLICT (user_id, cycle_id) DO NOTHING
      RETURNING to_jsonb(yz_votes.*) INTO v_row;
      RETURN COALESCE(v_row, 'null'::jsonb);

    WHEN 'vote_delete_many' THEN
      DELETE FROM yz_votes WHERE expires_at <= COALESCE((v_w->>'expiresAtLte')::timestamptz, v_now);
      RETURN jsonb_build_object('count', 0);

    WHEN 'create_song_atomic' THEN
      IF EXISTS (SELECT 1 FROM yz_songs WHERE created_by_user_id = v_data->>'userId'
                 AND expires_at > (v_data->>'now')::timestamptz) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'ALREADY_CREATED', 'message', '本周期你已发起过点歌，请等待过期后再试');
      END IF;
      IF EXISTS (SELECT 1 FROM yz_songs WHERE expires_at > (v_data->>'now')::timestamptz
                 AND review_status <> 'rejected'
                 AND ((platform = v_data->>'platform' AND source_id = v_data->>'sourceId')
                   OR normalized_title = v_data->>'normalizedTitle')) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'DUPLICATE_SONG', 'message', '这首歌在 30 天内已存在，不能重复发起');
      END IF;
      INSERT INTO yz_songs (
        id, platform, source_id, title, artist, cover_url, source_url,
        created_by_user_id, created_by_ip, created_by_account, created_at, expires_at,
        is_active, cycle_id, normalized_title
      ) VALUES (
        v_data->>'id', v_data->>'platform', v_data->>'sourceId', v_data->>'title',
        v_data->>'artist', v_data->>'coverUrl', v_data->>'sourceUrl',
        v_data->>'createdByUserId', v_data->>'createdByIp', v_data->>'createdByAccount',
        (v_data->>'now')::timestamptz, (v_data->>'expiresAt')::timestamptz,
        true, v_data->>'cycleId', v_data->>'normalizedTitle'
      )
      RETURNING to_jsonb(yz_songs.*) INTO v_row;
      RETURN jsonb_build_object('ok', true, 'song', v_row);

    WHEN 'create_vote_atomic' THEN
      IF EXISTS (SELECT 1 FROM yz_votes WHERE user_id = v_data->>'userId'
                 AND expires_at > (v_data->>'now')::timestamptz) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'ALREADY_VOTED', 'message', '本周期你已经投过票了');
      END IF;
      SELECT to_jsonb(s.*) INTO v_song FROM yz_songs s WHERE s.id = v_data->>'songId' LIMIT 1;
      IF v_song IS NULL OR NOT (v_song->>'isActive')::boolean
         OR (v_song->>'expiresAt')::timestamptz <= (v_data->>'now')::timestamptz THEN
        RETURN jsonb_build_object('ok', false, 'code', 'SONG_NOT_FOUND', 'message', '歌曲不存在或已过期');
      END IF;
      IF COALESCE(v_song->>'review_status', 'approved') <> 'approved' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'SONG_NOT_APPROVED', 'message', '该歌曲未审核通过，暂不能投票');
      END IF;
      IF (v_data->>'allowSelfVote')::boolean IS FALSE
         AND v_song->>'createdByUserId' = v_data->>'userId' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'SELF_VOTE_FORBIDDEN', 'message', '不允许投给自己发起的歌曲');
      END IF;
      IF EXISTS (SELECT 1 FROM yz_votes WHERE user_id = v_data->>'userId'
                 AND song_id = v_data->>'songId'
                 AND expires_at > (v_data->>'now')::timestamptz) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'DUPLICATE_VOTE', 'message', '不能重复投同一首歌');
      END IF;
      INSERT INTO yz_votes (id, song_id, user_id, created_at, expires_at, cycle_id)
      VALUES (v_data->>'id', v_data->>'songId', v_data->>'userId',
              (v_data->>'now')::timestamptz, (v_data->>'expiresAt')::timestamptz, v_data->>'cycleId')
      RETURNING to_jsonb(yz_votes.*) INTO v_row;
      RETURN jsonb_build_object('ok', true, 'vote', v_row);

    WHEN 'admin_find_by_token' THEN
      SELECT jsonb_build_object(
        'id', a.id, 'label', a.label, 'level', a.level,
        'enabled', a.enabled, 'isMaster', a.is_master,
        'createdAt', a.created_at, 'lastUsedAt', a.last_used_at, 'lastIp', a.last_ip
      ) INTO v_row
      FROM yz_admin_accounts a
      WHERE a.token_hash = v_data->>'tokenHash'
      LIMIT 1;
      RETURN COALESCE(v_row, 'null'::jsonb);

    WHEN 'admin_list' THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', a.id, 'label', a.label, 'level', a.level,
        'enabled', a.enabled, 'isMaster', a.is_master,
        'createdAt', a.created_at, 'lastUsedAt', a.last_used_at, 'lastIp', a.last_ip,
        'approvedIps', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('ip', p.ip, 'requestedAt', p.requested_at, 'reviewedAt', p.reviewed_at)
                           ORDER BY p.reviewed_at DESC NULLS LAST)
          FROM yz_admin_ip_approvals p WHERE p.admin_id = a.id AND p.status = 'approved'
        ), '[]'::jsonb),
        'pendingIps', COALESCE((
          SELECT count(*) FROM yz_admin_ip_approvals p WHERE p.admin_id = a.id AND p.status = 'pending'
        ), 0)
      ) ORDER BY a.level DESC, a.created_at ASC), '[]'::jsonb)
      INTO v_rows FROM yz_admin_accounts a;
      RETURN v_rows;

    WHEN 'admin_touch' THEN
      UPDATE yz_admin_accounts SET last_used_at = v_now, last_ip = v_data->>'ip'
      WHERE id = v_data->>'id';
      RETURN '{}'::jsonb;

    WHEN 'admin_create' THEN
      INSERT INTO yz_admin_accounts (id, label, level, token_hash, enabled, is_master)
      VALUES (v_data->>'id', v_data->>'label', (v_data->>'level')::integer,
              v_data->>'tokenHash', true, false)
      RETURNING jsonb_build_object(
        'id', id, 'label', label, 'level', level, 'enabled', enabled,
        'isMaster', is_master, 'createdAt', created_at, 'lastUsedAt', last_used_at, 'lastIp', last_ip
      ) INTO v_row;
      RETURN v_row;

    WHEN 'admin_update' THEN
      UPDATE yz_admin_accounts a SET
        label = COALESCE(v_data->>'label', a.label),
        enabled = COALESCE((v_data->>'enabled')::boolean, a.enabled),
        token_hash = COALESCE(v_data->>'tokenHash', a.token_hash)
      WHERE a.id = v_data->>'id' AND NOT a.is_master
      RETURNING jsonb_build_object(
        'id', a.id, 'label', a.label, 'level', a.level, 'enabled', a.enabled,
        'isMaster', a.is_master, 'createdAt', a.created_at, 'lastUsedAt', a.last_used_at, 'lastIp', a.last_ip
      ) INTO v_row;
      RETURN COALESCE(v_row, 'null'::jsonb);

    WHEN 'admin_delete' THEN
      IF EXISTS (SELECT 1 FROM yz_admin_accounts WHERE id = v_data->>'id' AND is_master = true) THEN
        RETURN jsonb_build_object('ok', false, 'message', '主二级管理员不能删除');
      END IF;
      IF EXISTS (SELECT 1 FROM yz_admin_accounts WHERE id = v_data->>'id' AND level = 2)
         AND (SELECT count(*) FROM yz_admin_accounts WHERE level = 2 AND enabled = true) <= 1 THEN
        RETURN jsonb_build_object('ok', false, 'message', '至少需要保留一个可用的二级管理员');
      END IF;
      DELETE FROM yz_admin_accounts WHERE id = v_data->>'id';
      RETURN jsonb_build_object('ok', true);

    WHEN 'admin_ip_find' THEN
      SELECT jsonb_build_object(
        'id', p.id, 'adminId', p.admin_id, 'ip', p.ip, 'status', p.status,
        'requestedAt', p.requested_at, 'reviewedAt', p.reviewed_at, 'reviewedBy', p.reviewed_by
      ) INTO v_row
      FROM yz_admin_ip_approvals p
      WHERE p.admin_id = v_data->>'adminId' AND p.ip = v_data->>'ip'
      LIMIT 1;
      RETURN COALESCE(v_row, 'null'::jsonb);

    WHEN 'admin_ip_request' THEN
      INSERT INTO yz_admin_ip_approvals (id, admin_id, ip, status)
      VALUES (v_data->>'id', v_data->>'adminId', v_data->>'ip', 'pending')
      ON CONFLICT (admin_id, ip) DO NOTHING
      RETURNING jsonb_build_object(
        'id', id, 'adminId', admin_id, 'ip', ip, 'status', status,
        'requestedAt', requested_at, 'reviewedAt', reviewed_at, 'reviewedBy', reviewed_by
      ) INTO v_row;
      IF v_row IS NULL THEN
        SELECT jsonb_build_object(
          'id', p.id, 'adminId', p.admin_id, 'ip', p.ip, 'status', p.status,
          'requestedAt', p.requested_at, 'reviewedAt', p.reviewed_at, 'reviewedBy', p.reviewed_by
        ) INTO v_row
        FROM yz_admin_ip_approvals p WHERE p.admin_id = v_data->>'adminId' AND p.ip = v_data->>'ip';
      END IF;
      RETURN v_row;

    WHEN 'admin_ip_list' THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', p.id, 'adminId', p.admin_id, 'label', a.label, 'level', a.level,
        'ip', p.ip, 'status', p.status, 'requestedAt', p.requested_at,
        'reviewedAt', p.reviewed_at, 'reviewedBy', p.reviewed_by
      ) ORDER BY CASE WHEN p.status = 'pending' THEN 0 ELSE 1 END, p.requested_at DESC), '[]'::jsonb)
      INTO v_rows
      FROM yz_admin_ip_approvals p JOIN yz_admin_accounts a ON a.id = p.admin_id
      WHERE (v_data->>'status' IS NULL OR p.status = v_data->>'status')
        AND (v_data->>'adminId' IS NULL OR p.admin_id = v_data->>'adminId');
      RETURN v_rows;

    WHEN 'admin_ip_decide' THEN
      UPDATE yz_admin_ip_approvals SET
        status = v_data->>'status', reviewed_at = v_now, reviewed_by = v_data->>'reviewedBy'
      WHERE id = v_data->>'id' AND status = 'pending'
      RETURNING jsonb_build_object(
        'id', id, 'adminId', admin_id, 'ip', ip, 'status', status,
        'requestedAt', requested_at, 'reviewedAt', reviewed_at, 'reviewedBy', reviewed_by
      ) INTO v_row;
      RETURN COALESCE(v_row, 'null'::jsonb);

    WHEN 'admin_ip_delete' THEN
      DELETE FROM yz_admin_ip_approvals WHERE id = v_data->>'id';
      RETURN '{}'::jsonb;

    ELSE
      RAISE EXCEPTION 'YZ_UNKNOWN_OP: %', p_op;
  END CASE;
END $$;

REVOKE ALL ON FUNCTION yz_rpc(text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION yz_rpc(text, text, jsonb) TO anon, authenticated;
