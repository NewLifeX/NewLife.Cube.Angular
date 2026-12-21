using System.ComponentModel;
using NewLife.Configuration;
using XCode.Configuration;

namespace NewLife.Cube;

/// <summary>Angular skin settings</summary>
/// <remarks>Source text is English; translations live in Locales/*.yml and are resolved per request language.</remarks>
[DisplayName("Angular skin settings")]
[Description("Angular skin specific settings, stored in the parameter dictionary")]
[Config("Angular")]
public class AngularSetting : Config<AngularSetting>
{
    /// <summary>Point to the parameter dictionary table</summary>
    static AngularSetting() => Provider = new DbConfigProvider { UserId = 0, Category = "Angular" };

    /// <summary>Default theme. light - light mode; dark - dark mode; system - follow the browser preference</summary>
    [Description("Default theme. light - light mode; dark - dark mode; system - follow the browser preference")]
    [Category("Appearance")]
    public String DefaultTheme { get; set; } = "system";
}
