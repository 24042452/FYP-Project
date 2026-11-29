-- Marketing additions: promotions a merchant builds themself (on the Promotions page) and Group Buys
-- (group deals customers join from an invite link). Composite (id, merchant_id) keys keep every row inside
-- one merchant, as in earlier migrations. Money is integer cents; times are UTC DATETIME(3).

CREATE TABLE custom_promotions (
  custom_promotion_id CHAR(36) NOT NULL, merchant_id CHAR(36) NOT NULL,
  title VARCHAR(60) NOT NULL, code VARCHAR(16) NOT NULL,
  discount_type ENUM('percent','fixed','free_item') NOT NULL,
  discount_value INT NOT NULL,                -- a percentage (1-100) for 'percent', else cents
  min_spend_cents INT NOT NULL DEFAULT 0,
  days VARCHAR(13) NOT NULL,                  -- weekdays it applies, Monday=0: '0,1,2,3,4'
  start_time CHAR(5) NOT NULL, end_time CHAR(5) NOT NULL,  -- 'HH:MM', end exclusive
  outlet_id CHAR(36) NULL,                    -- NULL = all outlets
  status ENUM('active','paused','draft') NOT NULL,
  redemptions INT NOT NULL DEFAULT 0, sales_cents BIGINT NOT NULL DEFAULT 0,
  estimated_extra_cents BIGINT NOT NULL DEFAULT 0, typical_spend_cents INT NOT NULL,
  is_sample TINYINT(1) NOT NULL DEFAULT 0,
  created_by CHAR(36) NULL, created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (custom_promotion_id), UNIQUE KEY uq_cpromo_id_merchant (custom_promotion_id, merchant_id),
  UNIQUE KEY uq_cpromo_code (merchant_id, code),
  CONSTRAINT fk_cpromo_merchant FOREIGN KEY (merchant_id) REFERENCES merchants (merchant_id) ON DELETE CASCADE,
  CONSTRAINT fk_cpromo_outlet FOREIGN KEY (outlet_id, merchant_id) REFERENCES outlets (outlet_id, merchant_id) ON DELETE CASCADE,
  CONSTRAINT fk_cpromo_user FOREIGN KEY (created_by) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE group_buys (
  group_buy_id CHAR(36) NOT NULL, merchant_id CHAR(36) NOT NULL,
  invite_token VARCHAR(43) NOT NULL,          -- random, in the customer invite link /group-buy/<token>
  title VARCHAR(60) NOT NULL, flow ENUM('shared_cart','split_link') NOT NULL,
  min_members TINYINT UNSIGNED NOT NULL, max_members TINYINT UNSIGNED NOT NULL, duration_minutes SMALLINT UNSIGNED NOT NULL,
  reward JSON NOT NULL,                       -- {type: 'flat_percent'|'flat_fixed'|'tiered_percent', ...}
  host_voucher_cents INT NOT NULL DEFAULT 0,
  status ENUM('open','locked','complete','failed') NOT NULL,
  expires_at DATETIME(3) NOT NULL, locked_at DATETIME(3) NULL,
  host_voucher_issued TINYINT(1) NOT NULL DEFAULT 0, voided_demo_payments INT NOT NULL DEFAULT 0,
  note VARCHAR(200) NOT NULL DEFAULT '',
  created_by CHAR(36) NULL, created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (group_buy_id), UNIQUE KEY uq_gbuy_id_merchant (group_buy_id, merchant_id),
  UNIQUE KEY uq_gbuy_token (invite_token), KEY idx_gbuy_merchant (merchant_id, created_at),
  CONSTRAINT fk_gbuy_merchant FOREIGN KEY (merchant_id) REFERENCES merchants (merchant_id) ON DELETE CASCADE,
  CONSTRAINT fk_gbuy_user FOREIGN KEY (created_by) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE group_buy_members (
  group_buy_member_id CHAR(36) NOT NULL, group_buy_id CHAR(36) NOT NULL, merchant_id CHAR(36) NOT NULL,
  name VARCHAR(40) NOT NULL, is_host TINYINT(1) NOT NULL DEFAULT 0, active TINYINT(1) NOT NULL DEFAULT 1,
  access_token_hash CHAR(64) NULL,            -- SHA-256 of the guest's own token (the host acts through the portal session)
  payment_status ENUM('not_required','pending','paid','void') NOT NULL,
  joined_at DATETIME(3) NOT NULL,
  PRIMARY KEY (group_buy_member_id), UNIQUE KEY uq_gbm_id_group (group_buy_member_id, group_buy_id, merchant_id),
  UNIQUE KEY uq_gbm_token (access_token_hash), KEY idx_gbm_group (group_buy_id, joined_at),
  CONSTRAINT fk_gbm_group FOREIGN KEY (group_buy_id, merchant_id) REFERENCES group_buys (group_buy_id, merchant_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE group_buy_items (
  group_buy_item_id CHAR(36) NOT NULL, group_buy_member_id CHAR(36) NOT NULL,
  group_buy_id CHAR(36) NOT NULL, merchant_id CHAR(36) NOT NULL,
  title VARCHAR(60) NOT NULL, amount_cents INT NOT NULL, created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (group_buy_item_id), KEY idx_gbi_member (group_buy_member_id, created_at),
  CONSTRAINT fk_gbi_member FOREIGN KEY (group_buy_member_id, group_buy_id, merchant_id)
    REFERENCES group_buy_members (group_buy_member_id, group_buy_id, merchant_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
