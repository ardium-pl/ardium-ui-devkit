import { Component } from '@angular/core';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import {
  DefaultUrlSerializer,
  Event,
  NavigationEnd,
  provideRouter,
  Router,
  UrlTree,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject } from 'rxjs';
import { queryParamSignal } from './query-param-signal';

class MockRouter {
  url = '/';
  readonly events = new Subject<Event>();

  private readonly serializer = new DefaultUrlSerializer();
  private navigationId = 0;

  parseUrl(url: string): UrlTree {
    return this.serializer.parse(url);
  }

  navigate(
    _: unknown[],
    extras: {
      queryParams?: Record<string, unknown>;
      queryParamsHandling?: 'merge' | '';
      replaceUrl?: boolean;
    },
  ): Promise<boolean> {
    const currentTree = this.parseUrl(this.url);
    const mergedParams =
      extras.queryParamsHandling === 'merge'
        ? { ...currentTree.queryParams, ...extras.queryParams }
        : { ...(extras.queryParams ?? {}) };

    const normalizedParams: Record<string, string> = {};
    for (const key of Object.keys(mergedParams)) {
      const value = mergedParams[key];
      if (value !== null && value !== undefined) {
        normalizedParams[key] = String(value);
      }
    }

    const queryString = new URLSearchParams(normalizedParams).toString();
    this.url = queryString ? `/?${queryString}` : '/';

    this.events.next(
      new NavigationEnd(this.navigationId++, this.url, this.url),
    );

    return Promise.resolve(true);
  }
}

describe('queryParamSignal', () => {
  let router: MockRouter;

  beforeEach(() => {
    router = new MockRouter();

    TestBed.configureTestingModule({
      providers: [{ provide: Router, useValue: router }],
    });
  });

  it('should update signal when query param changes externally', fakeAsync(() => {
    const signal = TestBed.runInInjectionContext(() =>
      queryParamSignal('initial', 'name'),
    );

    tick(0);

    router.navigate([], {
      queryParams: { name: 'external' },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });

    expect(signal()).toBe('external');
  }));

  it("should set initial value when a non-nullable signal's query param is set to null externally", fakeAsync(() => {
    const signal = TestBed.runInInjectionContext(() =>
      queryParamSignal('initial', { paramName: 'name', nonNullable: true }),
    );

    tick(0);

    router.navigate([], {
      queryParams: { name: 'external' },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });

    expect(signal()).toBe('external');

    tick(0);

    router.navigate([], {
      queryParams: { name: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });

    expect(signal()).toBe('initial');
  }));

  it('should not re-navigate when external update already matches signal state', fakeAsync(() => {
    const navigateSpy = spyOn(router, 'navigate').and.callThrough();

    const signal = TestBed.runInInjectionContext(() =>
      queryParamSignal('initial', 'name'),
    );

    tick(0);
    navigateSpy.calls.reset();

    router.navigate([], {
      queryParams: { name: 'external' },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });

    expect(signal()).toBe('external');
    expect(navigateSpy.calls.count()).toBe(1);
  }));

  it('should keep non-nullable signal value when url param is removed', fakeAsync(() => {
    const signal = TestBed.runInInjectionContext(() =>
      queryParamSignal('initial', { paramName: 'name', nonNullable: true }),
    );

    tick(0);

    router.navigate([], {
      queryParams: { name: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });

    expect(signal()).toBe('initial');
  }));
});

describe('queryParamSignal with the Angular router', () => {
  @Component({ template: '' })
  class TwoSignalsComponent {
    readonly first = queryParamSignal<string>('red', 'first');
    readonly second = queryParamSignal<string>('blue', 'second');
  }
  @Component({ template: '' })
  class OtherComponent {}

  const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

  async function setup(url: string) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'signals', component: TwoSignalsComponent },
          { path: 'other', component: OtherComponent },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(url, TwoSignalsComponent);
    await settle();
    return { harness, component, router: TestBed.inject(Router) };
  }

  it('should initialize multiple signals at the same time', async () => {
    const { component, router } = await setup('/signals?unrelated=1');

    expect(component.first()).toBe('red');
    expect(component.second()).toBe('blue');
    expect(router.parseUrl(router.url).queryParams).toEqual({
      unrelated: '1',
      first: 'red',
      second: 'blue',
    });
  });

  it('should prefer existing query params over the initial values', async () => {
    const { component, router } = await setup('/signals?first=green');

    expect(component.first()).toBe('green');
    expect(component.second()).toBe('blue');
    expect(router.url).toBe('/signals?first=green&second=blue');
  });

  it('should keep updates of multiple signals made at the same time', async () => {
    const { harness, component, router } = await setup('/signals');

    component.first.set('a');
    component.second.set('b');
    harness.detectChanges();
    await settle();
    expect(component.first()).toBe('a');
    expect(component.second()).toBe('b');
    expect(router.url).toBe('/signals?first=a&second=b');

    component.first.clear();
    component.second.set('c');
    harness.detectChanges();
    await settle();
    expect(component.first()).toBeNull();
    expect(component.second()).toBe('c');
    expect(router.url).toBe('/signals?second=c');
  });

  it('should still react to external changes', async () => {
    const { component, router } = await setup('/signals');

    await router.navigateByUrl('/signals?first=x');
    await settle();
    expect(component.first()).toBe('x');
    expect(component.second()).toBeNull();
  });

  it('should not add its params to other pages', async () => {
    const { component, harness, router } = await setup('/signals');

    component.first.set('a');
    harness.detectChanges();
    await router.navigateByUrl('/other');
    await settle();
    expect(router.url).toBe('/other');
  });
});
