using System.Runtime.CompilerServices;
#if PP_CORE
[assembly:InternalsVisibleTo("PP.music")]
[assembly:InternalsVisibleTo("PP.mail")]
[assembly:InternalsVisibleTo("PP.auth")]
[assembly:InternalsVisibleTo("PP.share")]
[assembly:InternalsVisibleTo("PP.search")]
[assembly:InternalsVisibleTo("PP.home")]
[assembly:InternalsVisibleTo("PP.memory")]
[assembly:InternalsVisibleTo("PP.translate")]
#else
[assembly:InternalsVisibleTo("PPIsland")]
#endif
