import type { Point } from '../types';

interface Spark extends Point {
  vx: number;
  vy: number;
  age: number;
  life: number;
}

const GRAVITY = 1100;
const LIMIT = 500;

export class Sparks {
  private sparks: Spark[] = [];

  burst({ x, y }: Point, strength: number, unit: number): void {
    const count = Math.round(14 + 40 * strength);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * 2 * Math.PI;
      const speed = (60 + Math.random() * 420 * (0.4 + strength)) * unit;
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 60 * unit,
        y,
        vx: Math.cos(angle) * speed * 0.7,
        vy: Math.sin(angle) * speed - 120 * unit,
        age: 0,
        life: 0.35 + Math.random() * 0.75,
      });
    }
    this.sparks = this.sparks.slice(-LIMIT);
  }

  draw(ctx: CanvasRenderingContext2D, dt: number, unit: number): void {
    this.sparks = this.sparks.filter((spark) => (spark.age += dt) < spark.life);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#fff6e8';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2 * unit;
    for (const spark of this.sparks) {
      spark.vy += GRAVITY * unit * dt;
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      ctx.globalAlpha = 1 - spark.age / spark.life;
      ctx.beginPath();
      ctx.moveTo(spark.x, spark.y);
      ctx.lineTo(spark.x - spark.vx * 0.016, spark.y - spark.vy * 0.016);
      ctx.stroke();
    }
    ctx.restore();
  }
}
