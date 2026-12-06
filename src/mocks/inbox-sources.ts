/** Loads every module's `src/mocks/<module>/inbox.ts`, which registers its
 *  approval source with the registry in `src/mocks/inbox.ts`. */
import.meta.glob("./*/inbox.ts", { eager: true });

export {};
