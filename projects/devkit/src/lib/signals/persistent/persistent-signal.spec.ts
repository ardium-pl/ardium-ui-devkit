import { Component, Injector, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  persistentSignal,
  PersistentSignalOptions,
  PersistentStorageMethod,
  WritablePersistentSignal,
} from './persistent-signal';

const KEY = 'persistent-signal-spec';

function createHost(
  options: Partial<PersistentSignalOptions<string>> = {},
): Type<{
  value: WritablePersistentSignal<string>;
  valueBeforeRender: string | null;
}> {
  @Component({ template: '{{ value() }}' })
  class HostComponent {
    readonly value = persistentSignal<string>('initial', {
      key: KEY,
      method: PersistentStorageMethod.LocalStorage,
      ...options,
    } as PersistentSignalOptions<string>);
    readonly valueBeforeRender = this.value();
  }
  return HostComponent;
}

function render<T>(host: Type<T>): ComponentFixture<T> {
  const fixture = TestBed.createComponent(host);
  fixture.detectChanges();
  // the effect is registered after the first render
  fixture.detectChanges();
  return fixture;
}

describe('persistentSignal', () => {
  const clearStorage = () => {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
    document.cookie = `${KEY}=; max-age=0; path=/`;
  };
  beforeEach(clearStorage);
  afterEach(clearStorage);

  for (const [name, method, storage] of [
    ['localStorage', PersistentStorageMethod.LocalStorage, localStorage],
    ['sessionStorage', PersistentStorageMethod.SessionStorage, sessionStorage],
  ] as const) {
    describe(name, () => {
      it('should hold the initial value until the first render', () => {
        storage.setItem(KEY, 'stored');
        const { componentInstance } = render(createHost({ method }));

        expect(componentInstance.valueBeforeRender).toBe('initial');
        expect(componentInstance.value()).toBe('stored');
      });

      it('should store the initial value when nothing is stored', () => {
        render(createHost({ method }));

        expect(storage.getItem(KEY)).toBe('initial');
      });

      it('should load and display the stored value', () => {
        storage.setItem(KEY, 'stored');
        const fixture = render(createHost({ method }));

        expect(fixture.componentInstance.value()).toBe('stored');
        expect(fixture.nativeElement.textContent).toBe('stored');
      });

      it('should save every later change', () => {
        const fixture = render(createHost({ method }));

        fixture.componentInstance.value.set('first');
        fixture.detectChanges();
        expect(storage.getItem(KEY)).toBe('first');

        fixture.componentInstance.value.set('second');
        fixture.detectChanges();
        expect(storage.getItem(KEY)).toBe('second');
      });

      it('should remove the stored value when cleared', () => {
        const fixture = render(createHost({ method }));

        fixture.componentInstance.value.clear();
        fixture.detectChanges();
        expect(storage.getItem(KEY)).toBeNull();
      });
    });
  }

  for (const [name, write, expected] of [
    ['set', (s) => s.set('early'), 'early'],
    ['set to the initial value', (s) => s.set('initial'), 'initial'],
    ['update', (s) => s.update((v) => v + '!'), 'initial!'],
    ['clear', (s) => s.clear(), null],
  ] as [
    string,
    (s: WritablePersistentSignal<string>) => void,
    string | null,
  ][]) {
    it(`should prefer a value written before the first render over the stored one (${name})`, () => {
      localStorage.setItem(KEY, 'stored');
      @Component({ template: '' })
      class EarlyWriteComponent {
        readonly value = persistentSignal<string>('initial', {
          key: KEY,
          method: PersistentStorageMethod.LocalStorage,
        });
        constructor() {
          write(this.value);
        }
      }
      const fixture = render(EarlyWriteComponent);

      expect(fixture.componentInstance.value()).toBe(expected);
      expect(localStorage.getItem(KEY)).toBe(expected);
    });
  }

  it('should keep the initial value and not access the storage on the server', () => {
    const globals = globalThis as { ngServerMode?: boolean };
    const previous = globals.ngServerMode;
    localStorage.setItem(KEY, 'stored');
    globals.ngServerMode = true;
    try {
      const fixture = render(createHost());

      expect(fixture.componentInstance.value()).toBe('initial');
      expect(localStorage.getItem(KEY)).toBe('stored');
    } finally {
      globals.ngServerMode = previous;
    }
  });

  it('should work outside of an injection context when given an injector', () => {
    @Component({ template: '' })
    class EmptyComponent {}
    const fixture = TestBed.createComponent(EmptyComponent);
    const value = persistentSignal<string>('initial', {
      key: KEY,
      method: PersistentStorageMethod.LocalStorage,
      injector: fixture.componentRef.injector.get(Injector),
    });
    fixture.detectChanges();
    fixture.detectChanges();

    value.set('changed');
    fixture.detectChanges();
    expect(localStorage.getItem(KEY)).toBe('changed');
  });

  describe('cookies', () => {
    const method = PersistentStorageMethod.Cookies;
    const future = new Date(Date.now() + 60 * 60 * 1000);

    for (const [name, options] of [
      ['no lifetime options', {}],
      ['maxAge', { maxAge: 60 }],
      ['an expires date', { expires: future }],
      ['an expires string', { expires: future.toUTCString() }],
    ] as const) {
      it(`should save, load and clear a cookie with ${name}`, () => {
        const fixture = render(createHost({ method, ...options }));
        expect(document.cookie).toContain(`${KEY}=initial`);

        fixture.componentInstance.value.set('a; b=ć');
        fixture.detectChanges();
        expect(document.cookie).toContain(
          `${KEY}=${encodeURIComponent('a; b=ć')}`,
        );
        expect(
          render(createHost({ method, ...options })).componentInstance.value(),
        ).toBe('a; b=ć');

        fixture.componentInstance.value.clear();
        fixture.detectChanges();
        expect(document.cookie).not.toContain(KEY);
      });
    }

    it('should pass the configured lifetime to the browser', () => {
      const setCookie = spyOnProperty(document, 'cookie', 'set');
      render(createHost({ method, expires: future, maxAge: 60 }));

      expect(setCookie.calls.mostRecent().args[0]).toBe(
        `${KEY}=initial; expires=${future.toUTCString()}; max-age=60; path=/`,
      );
    });
  });
});
