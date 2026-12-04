/** All benchmark fixtures (SPEC 13), in the order they run. */
import type { Fixture } from '../lib/types.ts';
import { cliTool } from './cli-tool.ts';
import { hackathonWeb } from './hackathon-web.ts';
import { mobileApi } from './mobile-api.ts';

export const FIXTURES: readonly Fixture[] = [hackathonWeb, cliTool, mobileApi];
