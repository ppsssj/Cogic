// an external package dependency
import { external } from "fakepkg";
export function useExternal(): number { return external(2); }
