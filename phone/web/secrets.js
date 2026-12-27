import { call, now } from "./native.js";
const NAMES = ["onlineKey", "emailPassword"];
export const hasSecret = (n) => now("has", { name: n }) === true;
export const secretList = () => Object.fromEntries(NAMES.map((n) => [n, hasSecret(n)]));
export const setSecret = (n, value) => call("secretSave", { name: n, value });
export const getSecret = (n) => call("secretRead", { name: n });
