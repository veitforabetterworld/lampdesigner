/** Die App auf einem freien Port, für Tests gegen echtes HTTP. */
export type TestServer = { base: string; close(): Promise<void> };

export async function startTestServer(): Promise<TestServer> {
  const { createApp } = await import("./app.js");
  const app = await createApp();
  const address = await app.listen({ port: 0, host: "127.0.0.1" });
  return { base: address, close: () => app.close() };
}
