'use strict';

class Session {
  constructor({ id = null, token = null, expiresAt = null, user = null } = {}) {
    this.id = id == null ? null : Number(id);
    this.token = token;
    this.expiresAt = expiresAt;
    this.user = user;
  }

  toPublic() {
    return {
      expiresAt: this.expiresAt,
      user: this.user ? this.user.toPublic() : null,
    };
  }
}

module.exports = { Session };
