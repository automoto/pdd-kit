import { isToolsTag } from "../tool-manifest-rules.ts";
import { archiveRoute } from "./verifier-access-rules.ts";

export function artifactSource(url: string, signIn: string | undefined) {
  const target = URL.parse(url);
  if (!target || (signIn !== undefined && signIn !== "github")) return undefined;
  let path: string;
  try {
    path = decodeURIComponent(target.pathname).replace(/\/{2,}/g, "/");
  } catch {
    return undefined;
  }
  const protectedSource = target.hostname.replace(/\.+$/, "") === "github.com" && /^\/githubnext\/pdd-kit\/releases\/download\/tools-/i.test(path);
  const route = archiveRoute(signIn === "github", protectedSource);
  if (route === "independent") return { route, pathname: target.pathname };
  if (route !== "authenticated") return undefined;
  const release = /^https:\/\/github\.com\/(githubnext)\/(pdd-kit)\/releases\/download\/(tools-[0-9.]+)\/([A-Za-z0-9][A-Za-z0-9._+-]{0,199})$/.exec(url);
  if (!release || !isToolsTag(release[3]!)) return undefined;
  return { route, pathname: target.pathname, release };
}
