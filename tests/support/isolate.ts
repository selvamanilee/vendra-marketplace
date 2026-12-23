// Each worker gets its own database, gateway port and data directory, so files can run in parallel.
const id = process.env.VITEST_POOL_ID ?? "1";
const url = new URL(process.env.DATABASE_URL!);
url.pathname += `_${id}`;
process.env.DATABASE_URL = url.toString();
process.env.PAYMENTS_TEST_BASE_URL = `http://127.0.0.1:${4600 + Number(id)}`;
process.env.LOCAL_DATA_DIR = `.data/test-${id}`;
