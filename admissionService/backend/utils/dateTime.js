// utils/dateTime.js
export function formatToIndianDateTime(date) {
  if (!date) return ''; // handle empty/null

  const options = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata', // IST
  };

  return new Date(date).toLocaleString('en-IN', options);
}
export function formatToIndianDate(date) {
  if (!date) return ''; // handle empty/null

  const options = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Kolkata', // IST
  };

  return new Date(date).toLocaleDateString('en-IN', options);
}
