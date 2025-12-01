import React, { useMemo } from "react";
import { motion } from "framer-motion";

const Waveform = ({
    data,
    title,
    currentTime,
    duration,
}: {
    data: number[];
    title?: string;
    currentTime?: number;
    duration?: number;
}) => {
    const pathData = useMemo(() => {
        if (!data || data.length === 0) return { fullPath: "", dynamicPath: "" };

        const width = 500;
        const height = 100;
        const middle = height / 2;
        const max = Math.max(...data.map((v) => Math.abs(v))) || 1;
        const step = data.length > 1 ? width / (data.length - 1) : width;

        const fullPath = data
            .map((val, i) => {
                const x = i * step;
                const y = middle - (val / max) * middle * 0.9;
                return `${i === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`;
            })
            .join(" ");

        let dynamicPath = "";
        if (currentTime !== undefined && duration !== undefined && duration > 0 && currentTime > 0) {
            const progress = Math.min(currentTime / duration, 1);
            const endIndex = Math.floor(progress * data.length);
            dynamicPath = data
                .slice(0, endIndex + 1)
                .map((val, i) => {
                    const x = i * step;
                    const y = middle - (val / max) * middle * 0.9;
                    return `${i === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`;
                })
                .join(" ");
        }

        return { fullPath, dynamicPath };
    }, [data, currentTime, duration]);

    const formatTime = (seconds: number | undefined) => {
        if (seconds === undefined || seconds <= 0) return "0:00";
        const minutes = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${minutes}:${secs < 10 ? "0" : ""}${secs}`;
    };

    return (
        <div className="relative h-full w-full">
            <svg
                viewBox="0 0 500 100"
                className="w-full h-auto rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900"
                preserveAspectRatio="none"
            >
                <rect x="0" y="0" width="500" height="100" className="fill-neutral-100 dark:fill-neutral-900" />
                <line
                    x1="0"
                    y1="50"
                    x2="500"
                    y2="50"
                    className="stroke-neutral-300 dark:stroke-neutral-700"
                    strokeWidth="1"
                />
                <path
                    d={pathData.fullPath}
                    fill="none"
                    className="stroke-indigo-500 dark:stroke-indigo-400"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
                {pathData.dynamicPath && (
                    <motion.path
                        d={pathData.dynamicPath}
                        fill="none"
                        stroke="url(#dynamicGradient)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.05, ease: "linear" }}
                    />
                )}
                <defs>
                    <linearGradient id="dynamicGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#8b5cf6" />
                        <stop offset="100%" stopColor="#3b82f6" />
                    </linearGradient>
                </defs>
            </svg>
            <div className="mt-2 flex justify-between items-center">
                {title && (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">{title}</p>
                )}
                {duration !== undefined && (
                    <motion.div
                        key={Math.floor(currentTime || 0)}
                        className="text-xs font-mono text-indigo-600 dark:text-indigo-400"
                        initial={{ scale: 0.95 }}
                        animate={{ scale: 1 }}
                        transition={{ duration: 0.2 }}
                    >
                        {formatTime(currentTime)} / {formatTime(duration)}
                    </motion.div>
                )}
            </div>
        </div>
    );
};

export default Waveform;