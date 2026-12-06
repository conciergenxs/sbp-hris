/**
 * Read API for the shared organisation data (entities, sites, departments,
 * levels, positions) and the employee roster. The Employees module owns
 * writes to employees (add, edit, transfer, resign) in src/lib/api/employees.ts.
 */
import { mockRequest } from "@/mocks/runtime";
import { branches, departments, entities, jobLevels, jobPositions } from "@/mocks/data/company";
import { employees } from "@/mocks/data/employees";

export function listOrg() {
  return mockRequest(() => ({ entities, branches, departments, jobLevels, jobPositions }));
}

export function listEmployees() {
  return mockRequest(() => employees);
}
