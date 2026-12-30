
process.env.TZ = "Asia/Kolkata";

export const getServerTime = () => {
    const now = new Date();

    return {
        server_time_ist: new Intl.DateTimeFormat("en-IN", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: true
        }).format(now),
        server_time_utc: now.toISOString(),
        timezone: "Asia/Kolkata",
        timestamp: now.getTime()
    };
};
