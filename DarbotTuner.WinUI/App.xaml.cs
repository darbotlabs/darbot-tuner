using Microsoft.UI.Xaml;

namespace DarbotTuner.WinUI;

public partial class App : Application
{
    private Window? window;

    public App()
    {
        InitializeComponent();
    }

    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        base.OnLaunched(args);
        window = new MainWindow();
        window.Activate();
    }
}
