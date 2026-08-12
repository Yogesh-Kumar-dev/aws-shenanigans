import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { faker } from "@faker-js/faker";
import { fake, setFaker } from "zod-schema-faker/v4";
import { ddb, TABLE } from "../lib/db.js";
import { TaskSchema } from "../lib/openapi.js";

setFaker(faker);

const FAKE_TASKS_COUNT = 10;

async function seed() {
  console.log(`Seeding ${FAKE_TASKS_COUNT} tasks into ${TABLE}...`);

  for (let i = 0; i < FAKE_TASKS_COUNT; i++) {
    const task = fake(TaskSchema);

    await ddb.send(new PutCommand({ TableName: TABLE, Item: task }));
    console.log(`  [${i + 1}/${FAKE_TASKS_COUNT}] ${task.title}`);
  }

  console.log("Done.");
}

try {
  await seed();
} catch (err) {
  console.error(err);
  process.exit(1);
}