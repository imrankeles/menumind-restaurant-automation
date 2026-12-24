require("dotenv").config();

const bcrypt = require("bcryptjs");
const db = require("../database/knex.ts");

const demoUsers = [
  {
    role: "waiter",
    fullName: "Ayşe Yılmaz",
    email: "ayseyilmaz@menumind.local",
    previousEmail: "garson@menumind.local",
    previousName: "Ayşe Garson",
    password: process.env.DEMO_WAITER_PASSWORD,
    phone: "05000000001",
  },
  {
    role: "admin",
    fullName: "Deniz Kaya",
    email: "denizkaya@menumind.local",
    previousEmail: "yonetici@menumind.local",
    previousName: "Deniz Yönetici",
    password: process.env.DEMO_ADMIN_PASSWORD,
    phone: "05000000002",
  },
];

async function seedUsers() {
  await db.transaction(async (trx) => {
    await trx("roles")
      .insert([{ name: "waiter" }, { name: "admin" }])
      .onConflict("name")
      .ignore();

    for (const demoUser of demoUsers) {
      if (!demoUser.password) {
        throw new Error(`${demoUser.role} hesabı için şifre bulunamadı.`);
      }

      const role = await trx("roles").where("name", demoUser.role).first("id");
      const passwordHash = await bcrypt.hash(demoUser.password, 12);

      let existing = await trx("users").where("email", demoUser.email).first("id");
      if (!existing) {
        existing = await trx("users")
          .where({ email: demoUser.previousEmail, role_id: role.id })
          .whereIn("full_name", [demoUser.fullName, demoUser.previousName])
          .first("id");
      }

      const values = {
        role_id: role.id,
        full_name: demoUser.fullName,
        password_hash: passwordHash,
        phone: demoUser.phone,
        email: demoUser.email,
      };
      if (existing) await trx("users").where("id", existing.id).update(values);
      else await trx("users").insert(values);

      console.log(`${demoUser.role} hesabı hazırlandı.`);
    }
  });

  console.log("Demo kullanıcıları başarıyla oluşturuldu.");
}

seedUsers()
  .catch((error) => {
    console.error("Kullanıcılar oluşturulamadı:", error.message);
    process.exitCode = 1;
  })
  .finally(() => db.destroy());
