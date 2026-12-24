# Fiş yazıcısına bağlı para çekmecesini açar (ESC p 0 25 250).
param([Parameter(Mandatory=$true)][string]$Yazici)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public static class Ham {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public class DI { public string ad; public string cikti; public string tip; }
  [DllImport("winspool.drv", CharSet=CharSet.Unicode, SetLastError=true)] static extern bool OpenPrinterW(string n, out IntPtr h, IntPtr d);
  [DllImport("winspool.drv", SetLastError=true)] static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", CharSet=CharSet.Unicode, SetLastError=true)] static extern int StartDocPrinterW(IntPtr h, int l, [In] DI d);
  [DllImport("winspool.drv", SetLastError=true)] static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError=true)] static extern bool WritePrinter(IntPtr h, byte[] b, int n, out int y);
  public static bool Gonder(string p, byte[] b) {
    IntPtr h; if (!OpenPrinterW(p, out h, IntPtr.Zero)) return false;
    try { DI d = new DI(); d.ad = "Para cekmecesi"; d.tip = "RAW"; if (StartDocPrinterW(h, 1, d) == 0) return false;
      int y; bool s = WritePrinter(h, b, b.Length, out y); EndDocPrinter(h); return s && y == b.Length; } finally { ClosePrinter(h); }
  }
}
"@
if (-not [Ham]::Gonder($Yazici, [byte[]](27,112,0,25,250))) { exit 1 }
