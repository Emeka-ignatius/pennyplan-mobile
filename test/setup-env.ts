// Tests never reach a real API; this only lets `lib/api` build its client.
process.env.EXPO_PUBLIC_API_URL = process.env.EXPO_PUBLIC_API_URL ?? "https://api.test";
