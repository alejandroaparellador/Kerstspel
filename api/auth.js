// Comprueba el PIN del organizador (variable KERST_PIN en Vercel).
module.exports=(req,res)=>{res.setHeader('Cache-Control','no-store');res.status(200).json({ok:String(req.query.k||'')===String(process.env.KERST_PIN||'1234')})};
