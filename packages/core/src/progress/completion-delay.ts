export function completionDelay(step: string, recordedStep: string, completedAt: number, now: number): number {
  // Only a completed plan whose last entry confirms completion has a countdown. Other plans return −1
  //@ ensures \result === -1 <==> (step !== "ship.done" || step !== recordedStep)
  // A completed plan stays visible for five seconds from the recorded time, with at most five seconds left if the clock moves back
  //@ ensures step === "ship.done" && recordedStep === step && now < completedAt ==> \result === 5000
  //@ ensures step === "ship.done" && recordedStep === step && now >= completedAt && now - completedAt < 5000 ==> \result === 5000 - (now - completedAt)
  //@ ensures step === "ship.done" && recordedStep === step && now - completedAt >= 5000 ==> \result === 0
  if (step !== "ship.done" || recordedStep !== step) return -1;
  if (now < completedAt) return 5000;
  const deadline = completedAt + 5000;
  return now >= deadline ? 0 : deadline - now;
}
