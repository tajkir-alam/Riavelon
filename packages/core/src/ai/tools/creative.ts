import type { AgentTool } from "../tool";
import { DESIGN_TOOLS } from "./design";
import { VIDEO_TOOLS } from "./video";

export const CREATIVE_TOOLS: AgentTool[] = [...DESIGN_TOOLS, ...VIDEO_TOOLS];
