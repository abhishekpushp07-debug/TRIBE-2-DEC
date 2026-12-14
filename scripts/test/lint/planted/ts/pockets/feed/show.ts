import type { Video } from "../../contracts/api";
import { stored } from "../upload/store";
export const shown: readonly Video[] = stored;
