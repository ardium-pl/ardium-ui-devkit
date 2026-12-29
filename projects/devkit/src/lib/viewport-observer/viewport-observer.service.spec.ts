import {
  AfterViewInit,
  Component,
  ElementRef,
  inject,
  PLATFORM_ID,
  viewChild,
} from '@angular/core';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ArdViewportObserverRef } from './viewport-observer-ref';
import { ArdiumViewportObserverService } from './viewport-observer.service';

const ID = 'viewport-observer-spec';

@Component({ template: `<div #item></div>` })
class HostComponent implements AfterViewInit {
  readonly service = inject(ArdiumViewportObserverService);
  readonly item = viewChild.required<ElementRef<HTMLElement>>('item');
  observer!: ArdViewportObserverRef;

  ngAfterViewInit(): void {
    this.observer = this.service.observeElement(this.item());
  }
}

describe('ArdiumViewportObserverService', () => {
  let element: HTMLElement;
  let rect: { top: number; bottom: number };
  let getRect: jasmine.Spy;

  beforeEach(() => {
    element = document.createElement('div');
    element.id = ID;
    document.body.appendChild(element);
    rect = { top: 10, bottom: 20 };
    getRect = spyOn(element, 'getBoundingClientRect').and.callFake(
      () => rect as DOMRect,
    );
  });
  afterEach(() => element.remove());

  describe('in the browser', () => {
    it('should allow observing an element from ngAfterViewInit', () => {
      const fixture = TestBed.createComponent(HostComponent);
      fixture.detectChanges();
      const { observer, item } = fixture.componentInstance;

      expect(observer.element).toBe(item().nativeElement);
      observer.destroy();
    });

    it('should be usable immediately after it is created', () => {
      const observer = TestBed.inject(
        ArdiumViewportObserverService,
      ).observeElement(element, { margin: { top: 1, bottom: 2 } });

      expect(observer.element).toBe(element);
      expect(observer.margins.top()).toBe(1);
      expect(observer.margins.bottom()).toBe(2);

      observer.setMargin(3);
      expect(observer.margins.top()).toBe(3);
      expect(observer.position()?.top).toBe(7);

      observer.destroy();
      expect(observer.isDestroyed()).toBe(true);
    });

    it('should measure the element after creation and on scroll', fakeAsync(() => {
      const observer = TestBed.inject(
        ArdiumViewportObserverService,
      ).observeById(ID);
      expect(observer.position()).toBeUndefined();

      tick();
      expect(observer.viewportRelation() as string).toBe('inside');
      expect(observer.isInViewport()).toBe(true);

      rect = { top: -20, bottom: -10 };
      document.dispatchEvent(new Event('scroll'));
      tick(100);
      expect(observer.viewportRelation() as string).toBe('above');
      expect(observer.isInViewport()).toBe(false);

      observer.destroy();
      rect = { top: 10, bottom: 20 };
      document.dispatchEvent(new Event('scroll'));
      tick(100);
      expect(observer.viewportRelation() as string).toBe('above');
    }));

    it('should throw when the element does not exist', () => {
      const service = TestBed.inject(ArdiumViewportObserverService);

      expect(() => service.observeById('missing')).toThrowError(/DKT-NF0001/);
      expect(() => service.observeByQuery('#missing')).toThrowError(/DKT-NF0002/);
    });
  });

  describe('on the server', () => {
    beforeEach(() =>
      TestBed.configureTestingModule({
        providers: [{ provide: PLATFORM_ID, useValue: 'server' }],
      }),
    );

    it('should not listen to events or measure the element', fakeAsync(() => {
      const listeners = [
        spyOn(window, 'addEventListener'),
        spyOn(document, 'addEventListener'),
      ];
      const service = TestBed.inject(ArdiumViewportObserverService);
      service.setScrollHost(document);

      for (const observer of [
        service.observeElement(element),
        service.observeById(ID),
        service.observeByQuery('#' + ID),
      ]) {
        tick(100);
        observer.recheck();
        observer.setMargin(5);
        service.recheckAll();
        tick(100);

        expect(observer.element).toBe(element);
        expect(observer.margins.top()).toBe(5);
        expect(observer.position()).toBeUndefined();
        expect(observer.viewportRelation()).toBeUndefined();
        expect(() => observer.destroy()).not.toThrow();
      }
      expect(getRect).not.toHaveBeenCalled();
      for (const listener of listeners) expect(listener).not.toHaveBeenCalled();
    }));
  });
});
