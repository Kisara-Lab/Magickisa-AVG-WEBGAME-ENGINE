import type { ComponentType } from "react";
import type {
  MinigameDefinition,
  MinigameResult,
  Value,
  Variables,
} from "./types";

export interface MinigameComponentProps {
  definition: MinigameDefinition;
  config: Record<string, Value>;
  variables: Variables;
  onProgress?: (patch: { score?: number; variables?: Variables }) => void;
  onFinish: (result: MinigameResult) => void;
  onCancel: () => void;
}

export const minigameRegistry = new Map<
  string,
  ComponentType<MinigameComponentProps>
>();

export const MINIGAME_INIT_MESSAGE = "magickisa:minigame:init";
export const MINIGAME_PROGRESS_MESSAGE = "magickisa:minigame:progress";
export const MINIGAME_FINISH_MESSAGE = "magickisa:minigame:finish";
