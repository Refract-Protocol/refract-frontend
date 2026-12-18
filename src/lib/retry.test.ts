import { describe, it, expect, vi } from 'vitest';
import { withRetry } from './retry';

class HttpError extends Error {
  status: number;
  constructor(status: number, message = `HTTP ${status}`) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

const noopSleep = vi.fn(() => Promise.resolve());

describe('withRetry', () => {
  it('does not retry 400 responses and rejects after one attempt', async () => {
    const fn = vi.fn().mockRejectedValue(new HttpError(400, 'Bad Request'));
    const sleep = vi.fn(() => Promise.resolve());

    await expect(
      withRetry(fn, { retries: 3, sleep })
    ).rejects.toThrow('Bad Request');

    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('does not retry 404 responses and rejects after one attempt', async () => {
    const fn = vi.fn().mockRejectedValue(new HttpError(404, 'Not Found'));
    const sleep = vi.fn(() => Promise.resolve());

    await expect(
      withRetry(fn, { retries: 3, sleep })
    ).rejects.toThrow('Not Found');

    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('retries 429 responses up to the configured retry count', async () => {
    const fn = vi.fn().mockRejectedValue(new HttpError(429, 'Too Many Requests'));
    const sleep = vi.fn(() => Promise.resolve());

    await expect(
      withRetry(fn, { retries: 3, sleep })
    ).rejects.toThrow('Too Many Requests');

    expect(fn).toHaveBeenCalledTimes(4);
    expect(sleep).toHaveBeenCalledTimes(3);
  });

  it('retries 503 responses up to the configured retry count', async () => {
    const fn = vi.fn().mockRejectedValue(new HttpError(503, 'Service Unavailable'));
    const sleep = vi.fn(() => Promise.resolve());

    await expect(
      withRetry(fn, { retries: 2, sleep })
    ).rejects.toThrow('Service Unavailable');

    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('resolves when a retryable error is followed by success', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new HttpError(503, 'Service Unavailable'))
      .mockResolvedValueOnce('ok');
    const sleep = vi.fn(() => Promise.resolve());

    await expect(withRetry(fn, { retries: 3, sleep })).resolves.toBe('ok');

    expect(fn).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('retries network failures with no status', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('Network error'));
    const sleep = vi.fn(() => Promise.resolve());

    await expect(
      withRetry(fn, { retries: 2, sleep })
    ).rejects.toThrow('Network error');

    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('uses the injected sleep for backoff delays', async () => {
    const fn = vi.fn().mockRejectedValue(new HttpError(500, 'Server Error'));
    const sleep = vi.fn(() => Promise.resolve());

    await expect(
      withRetry(fn, { retries: 2, sleep })
    ).rejects.toThrow('Server Error');

    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('does not call sleep when the first attempt succeeds', async () => {
    const fn = vi.fn().mockResolvedValue('ok');
    const sleep = vi.fn(() => Promise.resolve());

    await expect(withRetry(fn, { retries: 3, sleep })).resolves.toBe('ok');

    expect(fn).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});

// Keep the shared noop sleep referenced so linting does not flag it as unused
// if future tests need a default.
void noopSleep;