// Controle de fluxo do terminal (V25). O main conta os bytes mandados ao renderer; o renderer devolve
// ack depois que o xterm processou. Passou de HIGH sem ack → pausa o stream SSH (o servidor para de
// mandar); voltou para LOW → retoma. Um `cat` enorme não trava a UI nem enche a memória.
// O renderer manda ack a cada ACK_EVERY (shared/ssh.ts) = 64 KiB; o resto sem ack fica bem abaixo de HIGH.
export const FLOW_HIGH = 512 * 1024
export const FLOW_LOW = 128 * 1024

export class Flow {
  unacked = 0
  paused = false
  private pause: () => void
  private resume: () => void

  constructor(pause: () => void, resume: () => void) {
    this.pause = pause
    this.resume = resume
  }

  sent(n: number): void {
    this.unacked += n
    if (!this.paused && this.unacked > FLOW_HIGH) {
      this.paused = true
      this.pause()
    }
  }

  acked(n: number): void {
    this.unacked = Math.max(0, this.unacked - n)
    if (this.paused && this.unacked <= FLOW_LOW) {
      this.paused = false
      this.resume()
    }
  }
}
