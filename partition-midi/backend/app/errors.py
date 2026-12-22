"""Erreurs destinées à l'utilisateur : un code stable, un message et un conseil."""


class ConversionError(Exception):
    def __init__(self, code: str, message: str, hint: str = "", page: int | None = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.hint = hint
        self.page = page

    def as_dict(self) -> dict:
        return {"code": self.code, "message": self.message, "hint": self.hint, "page": self.page}


class Cancelled(Exception):
    """L'utilisateur a annulé la conversion."""


def unreadable_file() -> ConversionError:
    return ConversionError(
        "unreadable_file",
        "Ce fichier n'est pas une image JPG ou PNG, ni un PDF lisible.",
        "Vérifiez que le fichier s'ouvre sur votre appareil, puis réessayez.",
    )


def too_large() -> ConversionError:
    return ConversionError(
        "image_too_large",
        "L'image est trop grande pour être traitée.",
        "Réduisez-la ou recadrez-la autour de la partition.",
    )


def too_small() -> ConversionError:
    return ConversionError(
        "image_too_small",
        "L'image est trop petite pour distinguer les notes.",
        "Visez au moins 1000 pixels de large : photo de plus près, ou scan à 300 ppp.",
    )


def too_blurry() -> ConversionError:
    return ConversionError(
        "image_too_blurry",
        "L'image est trop floue : les lignes des portées ne se distinguent pas.",
        "Posez l'appareil, faites la mise au point sur la partition et reprenez la photo.",
    )


def sideways() -> ConversionError:
    return ConversionError(
        "image_sideways",
        "La partition semble couchée sur le côté.",
        "Faites-la pivoter d'un quart de tour avec l'outil de rotation.",
    )


def no_staff() -> ConversionError:
    return ConversionError(
        "no_staff_found",
        "Aucune portée n'a été trouvée sur l'image.",
        "Cadrez la partition bien à plat, sans ombre, et recadrez pour ne garder que la musique.",
    )


def no_notes() -> ConversionError:
    return ConversionError(
        "no_notes_found",
        "Des portées ont été trouvées, mais aucune note n'a pu être lue.",
        "Essayez une image plus nette ou plus contrastée.",
    )


def unsupported_layout(staves: int) -> ConversionError:
    return ConversionError(
        "unsupported_layout",
        f"Les systèmes comptent {staves} portées ; le moteur en gère une ou deux.",
        "Recadrez pour ne garder que le piano (deux portées) ou une seule voix.",
    )


def omr_failed() -> ConversionError:
    return ConversionError(
        "omr_failed",
        "Le moteur de reconnaissance n'a pas réussi à interpréter cette page.",
        "Recadrez autour des portées (sans titre ni paroles) et vérifiez que la page est droite.",
    )


def omr_timeout() -> ConversionError:
    return ConversionError(
        "omr_timeout",
        "La reconnaissance a pris trop de temps et a été arrêtée.",
        "Recadrez pour traiter moins de musique à la fois.",
    )
