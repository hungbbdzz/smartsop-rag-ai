import axios from 'axios';

export function extractApiErrorMessage(
  err: unknown,
  fallback = 'Thao tác thất bại. Vui lòng thử lại.',
): string {
  if (axios.isAxiosError(err)) {
    const detail = err.response?.data?.detail;
    if (typeof detail === 'string' && detail.trim()) {
      return detail;
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const firstMsg = detail[0]?.msg;
      if (typeof firstMsg === 'string') {
        return firstMsg;
      }
    }
    if (!err.response) {
      return 'Không thể kết nối đến máy chủ SmartSOP API. Vui lòng kiểm tra backend.';
    }
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}
