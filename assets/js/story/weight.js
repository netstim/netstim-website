// A value that follows another as if it had weight: a spring that never swings past its goal (critically damped), with a top speed. A wheel moves the
// page in steps, and a flick of the thumb sends it through three pictures in a second; what only copies that looks choppy, all the more on a phone in
// Low Power Mode, which draws thirty times a second. This sets off softly, keeps its speed and arrives softly. (As on lead-dbs.org.)
// `rate`: how fast it follows, per second; it is there after about 5 / rate s.
export function follow(rate) {
  let at = 0, speed = 0;
  return {
    jump(value) { at = value; speed = 0; return at; },
    // on by `seconds`, at most `limit` per second
    to(goal, seconds, limit) {
      const most = 2 * limit / rate, off = Math.min(most, Math.max(-most, at - goal)), near = at - off;
      const push = (speed + rate * off) * seconds, left = Math.exp(-rate * seconds);
      speed = (speed - rate * push) * left;
      at = near + (off + push) * left;
      return at;
    },
  };
}
