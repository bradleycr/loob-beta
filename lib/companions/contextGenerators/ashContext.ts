import type { DbClient as AstraDB } from '../../db/index';
import OpenAI from 'openai';
import BaseContextGenerator, { BaseContextConfig } from './baseContext';

export interface AshContextConfig extends BaseContextConfig {
  peopleTags?: string[];
}

/**
 * Ash is the People-Finder. Her retrieval leans toward community, belonging,
 * gatherings and groups — never festival or camp databases.
 */
export default class AshContextGenerator extends BaseContextGenerator {
  constructor(astraDb: AstraDB, openai: OpenAI, config: AshContextConfig = {}) {
    super(astraDb, openai, {
      specializedTags: ['community', 'people', 'gathering', 'group', 'belonging'],
      ...config,
    });
  }
}
