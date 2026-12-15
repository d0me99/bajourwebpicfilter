'use client'

import { useEffect, useState } from 'react'
import AppBar from '@mui/material/AppBar'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import { CarouselGenerator } from './carousel/CarouselGenerator'

// The portfolio for everyone: the look in every application, without sign-in. It reads its
// example article through /api/public/* and offers no editing and no AI.
// Like AppShell, it starts in a loading state: the generator draws on canvases and must never
// render on the server.
export function PublicPortfolio() {
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  return (
    <>
      <AppBar
        position="static"
        color="default"
        elevation={0}
        sx={{ borderBottom: 1, borderColor: 'divider' }}
      >
        <Toolbar>
          <Typography variant="h1" component="h1" sx={{ flexGrow: 1, fontSize: '1.25rem' }}>
            Bajour · Basler Rasterfilm
          </Typography>
          <Button size="small" href="/">
            Zum Generator
          </Button>
        </Toolbar>
      </AppBar>
      <Box sx={{ p: { xs: 2, sm: 3 } }}>
        {ready ? (
          <CarouselGenerator portfolio publicView />
        ) : (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
            <CircularProgress />
          </Box>
        )}
      </Box>
    </>
  )
}
