import {cleanup,render,screen,act} from "@testing-library/react";
import {afterEach,describe,it,expect,vi} from "vitest";
import {MaintenanceNotice} from "./MaintenanceNotice";
afterEach(()=>{cleanup();vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();});
describe('release maintenance notice',()=>{
 it('replaces interactive content during maintenance and restores it when the freeze clears',async()=>{
  vi.useFakeTimers();vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');let frozen=true;
  vi.stubGlobal('fetch',vi.fn(async()=>Response.json({maintenance:frozen})));localStorage.setItem('synthetic-session','retained');
  render(<MaintenanceNotice><button>Normal portal action</button></MaintenanceNotice>);
  await act(async()=>{await vi.advanceTimersByTimeAsync(1);});expect(screen.getByRole('heading',{name:'Scheduled maintenance'})).toBeInTheDocument();expect(screen.queryByRole('button',{name:'Normal portal action'})).not.toBeInTheDocument();
  frozen=false;await act(async()=>{await vi.advanceTimersByTimeAsync(15000);});expect(screen.getByRole('button',{name:'Normal portal action'})).toBeInTheDocument();expect(localStorage.getItem('synthetic-session')).toBe('retained');
 });
 it('reacts to the explicit API maintenance event without manufacturing a freeze on network failure',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>{throw new Error('Offline');}));render(<MaintenanceNotice><button>Normal portal action</button></MaintenanceNotice>);
  await act(async()=>{});expect(screen.getByRole('button',{name:'Normal portal action'})).toBeInTheDocument();act(()=>window.dispatchEvent(new Event('kissmet:maintenance')));expect(screen.getByRole('alert')).toHaveTextContent('New submissions are paused');
 });
});
