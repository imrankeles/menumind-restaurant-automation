const { Store } = require("express-session");
const db = require("./knex.ts");

class KnexSessionStore extends Store {
  constructor() {
    super();
    this.ready = null;
    this.lastPrune = 0;
  }

  async ensureTable() {
    if (!this.ready) {
      this.ready = (async () => {
        if (!(await db.schema.hasTable("user_sessions"))) {
          await db.schema.createTable("user_sessions", (table) => {
            table.string("sid").primary();
            table.json("sess").notNullable();
            table.timestamp("expire", { useTz: false, precision: 6 }).notNullable().index();
          });
        }
      })().catch((error) => {
        this.ready = null;
        throw error;
      });
    }
    return this.ready;
  }

  expiration(session) {
    return session.cookie?.expires
      ? new Date(session.cookie.expires)
      : new Date(Date.now() + 8 * 60 * 60 * 1000);
  }

  get(sid, callback) {
    this.ensureTable()
      .then(() => db("user_sessions").where({ sid }).where("expire", ">", new Date()).first("sess"))
      .then((record) => callback(null, record?.sess ?? null), callback);
  }

  set(sid, session, callback = () => {}) {
    const record = { sid, sess: JSON.stringify(session), expire: this.expiration(session) };
    this.ensureTable()
      .then(async () => {
        await db("user_sessions").insert(record).onConflict("sid").merge(["sess", "expire"]);
        if (Date.now() - this.lastPrune > 15 * 60 * 1000) {
          this.lastPrune = Date.now();
          await db("user_sessions").where("expire", "<=", new Date()).del();
        }
      })
      .then(() => callback(null), callback);
  }

  touch(sid, session, callback = () => {}) {
    this.ensureTable()
      .then(() =>
        db("user_sessions")
          .where({ sid })
          .update({
            expire: this.expiration(session),
          }),
      )
      .then(() => callback(null), callback);
  }

  destroy(sid, callback = () => {}) {
    this.ensureTable()
      .then(() => db("user_sessions").where({ sid }).del())
      .then(() => callback(null), callback);
  }
}

module.exports = KnexSessionStore;
