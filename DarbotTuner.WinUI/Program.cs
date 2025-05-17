using Microsoft.UI.Xaml;

namespace DarbotTuner.WinUI;

public partial class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        Application.Start((p) => new App());
    }
}
