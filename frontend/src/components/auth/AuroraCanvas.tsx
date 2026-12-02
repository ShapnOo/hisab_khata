"use client";

import React, { useEffect, useRef } from "react";
import type { ThemeMode } from "@/hooks/useAuth";

export function AuroraCanvas({ theme }: { theme: ThemeMode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const themeRef = useRef(theme);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let time = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = canvas.offsetWidth * dpr;
      canvas.height = canvas.offsetHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const draw = () => {
      const w = canvas.offsetWidth;
      const h = canvas.offsetHeight;
      const isDark = themeRef.current === "dark";
      time += 0.012;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = isDark ? "#06081a" : "#e8edf8";
      ctx.fillRect(0, 0, w, h);

      for (let ribbon = 0; ribbon < 5; ribbon++) {
        ctx.beginPath();
        const baseY = h * (0.14 + ribbon * 0.17);
        const amplitude = 48 + ribbon * 20;
        const speed = time * (0.85 + ribbon * 0.25);

        ctx.moveTo(0, baseY);
        for (let x = 0; x <= w; x += 4) {
          const y =
            baseY +
            Math.sin(x * 0.004 + speed) * amplitude +
            Math.sin(x * 0.007 + speed * 1.3) * (amplitude * 0.5);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();

        const hue = 205 + ribbon * 10;
        const gradient = ctx.createLinearGradient(0, baseY - amplitude, 0, h);
        if (isDark) {
          gradient.addColorStop(0, `hsla(${hue}, 88%, 65%, 0)`);
          gradient.addColorStop(0.25, `hsla(${hue}, 88%, 58%, ${0.18 - ribbon * 0.02})`);
          gradient.addColorStop(1, `hsla(${hue}, 88%, 32%, 0)`);
        } else {
          gradient.addColorStop(0, `hsla(${hue}, 78%, 65%, 0)`);
          gradient.addColorStop(0.25, `hsla(${hue}, 78%, 56%, ${0.22 - ribbon * 0.022})`);
          gradient.addColorStop(1, `hsla(${hue}, 78%, 48%, 0)`);
        }
        ctx.fillStyle = gradient;
        ctx.fill();
      }

      animId = requestAnimationFrame(draw);
    };

    draw();
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="fixed inset-0 z-0 w-full h-full pointer-events-none" />;
}
