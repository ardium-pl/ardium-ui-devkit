import { normalizePath } from './_utils';

describe('normalizePath', () => {
  it('should join segments with single slashes', () => {
    expect(normalizePath(['users/', '/5/', '/posts'])).toBe('users/5/posts');
  });

  it('should support numbers, including 0', () => {
    expect(normalizePath(['users', 5])).toBe('users/5');
    expect(normalizePath(['users', 0])).toBe('users/0');
    expect(normalizePath([0, 'users', 0, 'posts'])).toBe('0/users/0/posts');
  });

  it('should skip empty segments', () => {
    const segments = ['users', '', null, undefined, NaN, 'posts'] as string[];
    expect(normalizePath(segments)).toBe('users/posts');
  });

  it('should trim a string path', () => {
    expect(normalizePath(' users/5 ')).toBe('users/5');
  });
});
