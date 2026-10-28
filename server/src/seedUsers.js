require("dotenv").config();

const bcrypt = require("bcryptjs");
const  pool  = require("./db");

const demoUsers = [
  {
    role: "waiter",
    fullName: "Ayşe Garson",
    email: "garson@menumind.local",
    password: process.env.DEMO_WAITER_PASSWORD,
    phone: "05000000001"
  },
  {
    role: "admin",
    fullName: "Deniz Yönetici",
    email: "yonetici@menumind.local",
    password: process.env.DEMO_ADMIN_PASSWORD,
    phone: "05000000002"
  }
];

async function seedUsers() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

   for (const roleName of ["waiter", "admin"]) {
  const existingRole = await client.query(
    `SELECT id FROM roles WHERE name = $1`,
    [roleName]
  );

  if (existingRole.rowCount === 0) {
    await client.query(
      `INSERT INTO roles (name) VALUES ($1)`,
      [roleName]
    );
  }
}

    for (const demoUser of demoUsers) {
      if (!demoUser.password) {
        throw new Error(`${demoUser.role} hesabı için şifre bulunamadı.`);
      }

      const roleResult = await client.query(
        `SELECT id FROM roles WHERE name = $1`,
        [demoUser.role]
      );

      const passwordHash = await bcrypt.hash(demoUser.password, 12);

      const existingUser = await client.query(
        `SELECT id FROM users WHERE email = $1`,
        [demoUser.email]
      );

      if (existingUser.rowCount > 0) {
        await client.query(
          `
            UPDATE users
            SET
              role_id = $1,
              full_name = $2,
              password_hash = $3,
              phone = $4
            WHERE email = $5
          `,
          [
            roleResult.rows[0].id,
            demoUser.fullName,
            passwordHash,
            demoUser.phone,
            demoUser.email
          ]
        );
      } else {
        await client.query(
          `
            INSERT INTO users (
              role_id,
              full_name,
              email,
              password_hash,
              phone
            )
            VALUES ($1, $2, $3, $4, $5)
          `,
          [
            roleResult.rows[0].id,
            demoUser.fullName,
            demoUser.email,
            passwordHash,
            demoUser.phone
          ]
        );
      }

      console.log(`${demoUser.role} hesabı hazırlandı.`);
    }

    await client.query("COMMIT");
    console.log("Demo kullanıcıları başarıyla oluşturuldu.");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Kullanıcılar oluşturulamadı:", error.message);
  } finally {
    client.release();
    await pool.end();
  }
}

seedUsers();