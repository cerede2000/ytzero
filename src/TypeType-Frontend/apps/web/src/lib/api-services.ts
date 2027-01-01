import { request } from "./api";
import { API_BASE as BASE } from "./env";

export type ServiceInfo = {
  id: number;
  name: string;
  kind: "builtin" | "plugin";
  pluginId?: string;
  capabilities: string[];
  urlHosts?: string[];
  icon?: string;
  available: boolean;
};

export function fetchServices(): Promise<ServiceInfo[]> {
  return request(`${BASE}/services`);
}
