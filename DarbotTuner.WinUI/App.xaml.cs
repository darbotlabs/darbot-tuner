using Microsoft.UI.Xaml;

namespace DarbotTuner.WinUI;

public partial class App : Application
{
    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        base.OnLaunched(args);
        var window = new MainWindow();
        window.Activate();
    }
}
