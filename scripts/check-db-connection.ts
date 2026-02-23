import postgres from "postgres";
import "dotenv/config";

async function checkConnection() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    console.error("❌ DATABASE_URL is not set in environment variables.");
    process.exit(1);
  }

  // Hide password in logs
  const maskedUrl = connectionString.replace(/:[^:@]*@/, ":***@");
  console.log(`Checking connection to: ${maskedUrl}`);

  if (connectionString.startsWith("mysql://")) {
    console.error("❌ DATABASE_URL starts with 'mysql://', but this project is configured for PostgreSQL.");
    console.error("   Please use a PostgreSQL connection string (e.g., postgres://...).");
    process.exit(1);
  }

  try {
    const sql = postgres(connectionString, { max: 1 });
    const result = await sql`SELECT 1 as connected`;
    await sql.end();

    if (result && result.length > 0 && result[0].connected === 1) {
        console.log("✅ Database connection successful!");
        process.exit(0);
    } else {
        console.error("❌ Database connection failed: Unexpected result.");
        process.exit(1);
    }
  } catch (error) {
    console.error("❌ Database connection failed:");
    if (error instanceof Error) {
        console.error(`   ${error.message}`);
        if ((error as any).code === "ECONNREFUSED") {
            console.error("   Suggestion: Check if the database server is running and the host/port are correct.");
        }
    } else {
        console.error(error);
    }
    process.exit(1);
  }
}

checkConnection();
