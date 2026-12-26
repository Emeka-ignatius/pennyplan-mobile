/**
 * Runs the web repo's Vitest tests under Jest WITHOUT editing them.
 *
 * The tests for the shared files (money, debt and business maths, messages, i18n) are copied byte-identical with the
 * files they test (shared-manifest.json), so `pnpm shared:check` catches drift in the tests too. They start with
 * `import { describe, expect, it } from "vitest"`; Jest maps "vitest" to this file (package.json `jest.moduleNameMapper`,
 * tsconfig `paths`).
 *
 * The one real difference: Vitest's `expect(value, message)` takes a message to show on failure; Jest's takes one
 * argument. `expect` here accepts the message and puts it in front of the failure.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect as jestExpect, it, jest, test } from "@jest/globals";

function annotate(error: unknown, message: string): unknown {
  if (error instanceof Error) error.message = `${message}\n\n${error.message}`;
  return error;
}

/** Wraps every matcher (and `.not`, `.rejects`, `.resolves`) so a failure carries the message. */
function withMessage<T extends object>(matchers: T, message: string): T {
  return new Proxy(matchers, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver) as unknown;
      if (typeof value === "function") {
        return (...args: unknown[]) => {
          try {
            const result = (value as (...a: unknown[]) => unknown).apply(target, args);
            if (result instanceof Promise) return result.catch((e: unknown) => Promise.reject(annotate(e, message)));
            return result;
          } catch (e) {
            throw annotate(e, message);
          }
        };
      }
      if (value && typeof value === "object") return withMessage(value, message);
      return value;
    },
  });
}

type JestExpect = typeof jestExpect;
type Expect = JestExpect & (<T>(actual: T, message?: string) => ReturnType<JestExpect>);

const expectWithMessage = (actual: unknown, message?: string) => {
  const matchers = jestExpect(actual);
  return message ? withMessage(matchers, message) : matchers;
};

export const expect = Object.assign(expectWithMessage, jestExpect) as unknown as Expect;
export { afterAll, afterEach, beforeAll, beforeEach, describe, it, test };
export const vi = jest;
