import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  accounts,
  roleByKey,
  type ModuleKey,
  type Role,
  type UserAccount,
} from "@/mocks/data/users";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import { entities, type Entity } from "@/mocks/data/company";
import { installMockFileLinkInterceptor } from "@/mocks/files";

const SESSION_KEY = "sbp.session";
const ENTITY_KEY = "sbp.entity";

export interface Session {
  account: UserAccount;
  employee: Employee;
  role: Role;
  /** Companies this account may see. */
  allowedEntities: Entity[];
  /** Currently selected company filter: an entity id or "all". */
  entityId: string | "all";
  setEntityId: (id: string | "all") => void;
  can: (module: ModuleKey) => boolean;
  /** Entity ids currently in view (selected one, or every allowed one). */
  entityIdsInView: string[];
  /** For managers: ids of everyone in their reporting tree. */
  teamIds: Set<string> | null;
}

interface AuthState {
  session: Session | null;
  ready: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  switchAccount: (accountId: string) => void;
  signOut: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

function readStored(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function reportsOf(managerId: string): Set<string> {
  const out = new Set<string>();
  const queue = [managerId];
  while (queue.length) {
    const id = queue.shift()!;
    for (const e of employees) {
      if (e.managerId === id && !out.has(e.id)) {
        out.add(e.id);
        queue.push(e.id);
      }
    }
  }
  return out;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [accountId, setAccountId] = useState<string | null>(null);
  const [entityId, setEntityIdState] = useState<string | "all">("all");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = readStored();
    if (stored && accounts.some((a) => a.id === stored)) setAccountId(stored);
    try {
      const ent = localStorage.getItem(ENTITY_KEY);
      if (ent) setEntityIdState(ent);
    } catch {
      /* ignore */
    }
    setReady(true);
    return installMockFileLinkInterceptor();
  }, []);

  const setEntityId = useCallback((id: string | "all") => {
    setEntityIdState(id);
    try {
      localStorage.setItem(ENTITY_KEY, id);
    } catch {
      /* ignore */
    }
  }, []);

  const persist = (id: string | null) => {
    try {
      if (id) localStorage.setItem(SESSION_KEY, id);
      else localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  };

  const signIn = useCallback(
    async (email: string, password: string) => {
      await new Promise((r) => setTimeout(r, 650));
      const emp = employees.find((e) => e.email.toLowerCase() === email.trim().toLowerCase());
      const acc = emp && accounts.find((a) => a.employeeId === emp.id);
      if (!acc) throw new Error("We couldn't find an SBP People account for that email.");
      if (password.length < 6) throw new Error("Incorrect password. Check it and try again.");
      persist(acc.id);
      setAccountId(acc.id);
      setEntityId("all");
    },
    [setEntityId],
  );

  const switchAccount = useCallback(
    (id: string) => {
      persist(id);
      setAccountId(id);
      setEntityId("all");
    },
    [setEntityId],
  );

  const signOut = useCallback(() => {
    persist(null);
    setAccountId(null);
  }, []);

  const session = useMemo<Session | null>(() => {
    const account = accounts.find((a) => a.id === accountId);
    if (!account) return null;
    const employee = employeeById(account.employeeId)!;
    const role = roleByKey(account.role);
    const allowedEntities =
      account.entityScope === "all"
        ? entities
        : entities.filter((e) => (account.entityScope as string[]).includes(e.id));
    const effective =
      entityId !== "all" && allowedEntities.some((e) => e.id === entityId) ? entityId : "all";
    return {
      account,
      employee,
      role,
      allowedEntities,
      entityId: allowedEntities.length === 1 ? allowedEntities[0]!.id : effective,
      setEntityId,
      can: (m) => role.modules.includes(m),
      entityIdsInView:
        allowedEntities.length === 1
          ? [allowedEntities[0]!.id]
          : effective === "all"
            ? allowedEntities.map((e) => e.id)
            : [effective],
      teamIds: account.role === "manager" ? reportsOf(employee.id) : null,
    };
  }, [accountId, entityId, setEntityId]);

  const value = useMemo(
    () => ({ session, ready, signIn, switchAccount, signOut }),
    [session, ready, signIn, switchAccount, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

/** The signed-in session. Only call inside the authenticated layout. */
export function useSession(): Session {
  const { session } = useAuth();
  if (!session) throw new Error("No session");
  return session;
}

/**
 * Filters a list of things that belong to employees down to what the
 * current session may see: the selected company, and for managers only
 * their reporting tree.
 */
export function useScope() {
  const s = useSession();
  return useMemo(() => {
    const inView = new Set(s.entityIdsInView);
    const visibleEmployee = (e: Pick<Employee, "id" | "entityId">) =>
      inView.has(e.entityId) && (!s.teamIds || s.teamIds.has(e.id) || e.id === s.employee.id);
    return {
      entityIds: s.entityIdsInView,
      teamIds: s.teamIds,
      visibleEmployee,
      /** Filter rows that carry an employeeId. */
      byEmployee<T extends { employeeId: string }>(rows: T[]): T[] {
        return rows.filter((r) => {
          const e = employeeById(r.employeeId);
          return e ? visibleEmployee(e) : false;
        });
      },
    };
  }, [s]);
}
