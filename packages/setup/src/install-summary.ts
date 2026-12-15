export function installSummary(version: string, names: string, actions: string[]): string {
  // Without a configured agent, the installer explains how to run setup instead of suggesting a first prompt
  //@ ensures names === "" ==> \result === "PDD Kit " + version + " installed.\n\nInstall a supported coding agent, then run pdd-kit setup.\n"
  // With one or two actions, the installer names the configured agents and offers their actions before the first prompt
  //@ ensures names !== "" && actions.length > 0 && actions.length <= 2 ==> \result === "PDD Kit " + version + " installed for " + names + ".\n\nIn your project folder, " + actions.join(" or ") + ".\nThen ask your agent: “Verify my codebase.”\n"
  // With more than two actions or no specific action, the installer gives one restart instruction before the first prompt
  //@ ensures names !== "" && (actions.length === 0 || actions.length > 2) ==> \result === "PDD Kit " + version + " installed for " + names + ".\n\nIn your project folder, restart your preferred agent.\nThen ask your agent: “Verify my codebase.”\n"
  if (names === "") return `PDD Kit ${version} installed.\n\nInstall a supported coding agent, then run pdd-kit setup.\n`;
  const start = actions.length === 0 || actions.length > 2 ? "restart your preferred agent" : actions.join(" or ");
  return `PDD Kit ${version} installed for ${names}.\n\nIn your project folder, ${start}.\nThen ask your agent: “Verify my codebase.”\n`;
}
