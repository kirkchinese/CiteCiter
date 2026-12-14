import { Context } from '@deepseek-ai/cordis';
import type { SessionStore } from '@deepseek-ai/dsh-session';
import type { SessionDataService } from '@deepseek-ai/dsh-session-data';
import type PersistedSessionDataService from '@deepseek-ai/dsh-session-data-persisted';
import type Store from '@deepseek-ai/dsh-session-store';
import type { CiterSessionAccess } from './citer-session-access.ts';
/** Open and fork only in the Topic backend, but evaluate the host's registered states on the Topic's own log. */
export declare function createCiterSessionData(Base: typeof PersistedSessionDataService, states: SessionDataService): typeof PersistedSessionDataService;
/** Own live Topic membership without advertising it as a root Host conversation. */
export declare function createCiterSessionStore(Base: typeof Store, access: CiterSessionAccess): new (ctx: Context, fallback: {
    readonly store: SessionStore;
}) => Store;
