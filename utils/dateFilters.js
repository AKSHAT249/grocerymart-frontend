import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);

export const TIMEZONE = "Asia/Kolkata";

export const getDateRange = (preset) => {
  const today = dayjs().tz(TIMEZONE).startOf("day");

  // Monday is the beginning of the week
  const monday = today.subtract((today.day() + 6) % 7, "day");

  switch (preset) {
    case "today":
      return {
        startDate: today.format("YYYY-MM-DD"),
        endDate: today.format("YYYY-MM-DD"),
      };

    case "yesterday": {
      const yesterday = today.subtract(1, "day");

      return {
        startDate: yesterday.format("YYYY-MM-DD"),
        endDate: yesterday.format("YYYY-MM-DD"),
      };
    }

    case "last_7_days":
      return {
        startDate: today.subtract(6, "day").format("YYYY-MM-DD"),
        endDate: today.format("YYYY-MM-DD"),
      };

    case "this_week":
      return {
        startDate: monday.format("YYYY-MM-DD"),
        endDate: monday.add(6, "day").format("YYYY-MM-DD"),
      };

    case "last_week": {
      const lastMonday = monday.subtract(7, "day");

      return {
        startDate: lastMonday.format("YYYY-MM-DD"),
        endDate: lastMonday.add(6, "day").format("YYYY-MM-DD"),
      };
    }

    case "last_month": {
      const lastMonth = today.subtract(1, "month");

      return {
        startDate: lastMonth.startOf("month").format("YYYY-MM-DD"),
        endDate: lastMonth.endOf("month").format("YYYY-MM-DD"),
      };
    }

    default:
      return null;
  }
};
