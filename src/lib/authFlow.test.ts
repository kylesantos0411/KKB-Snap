import assert from "node:assert/strict";
import test from "node:test";
import { resolveLaunchRoute, validateDevOtp } from "./authFlow";
import { AppUser } from "../types/domain";

const host: AppUser = {
  id: "host",
  email: "host@example.com",
  isAnonymous: false,
  profile: {
    userId: "host",
    displayName: "Ari",
    createdAt: "2026-06-15T00:00:00.000Z",
    updatedAt: "2026-06-15T00:00:00.000Z",
  },
};

test("routes returning hosts to the dashboard", () => {
  assert.equal(resolveLaunchRoute("authenticated", host), "/dashboard");
  assert.equal(resolveLaunchRoute("authenticated", { ...host, profile: undefined }), "/onboarding");
  assert.equal(resolveLaunchRoute("anonymous", { ...host, isAnonymous: true }), "/");
  assert.equal(resolveLaunchRoute("signedOut"), "/");
});

test("uses the documented development OTP", () => {
  assert.equal(validateDevOtp("123456"), true);
  assert.equal(validateDevOtp("111111"), false);
});
